// 邮件翻译服务：模型来源与验证码识别（ai-service.js）完全相同，不新增环境变量、不写死其他模型
// 模型取部署配置 c.env.ai_model，未配置时沿用 ai-service 现有的回退逻辑
// 开关、目标语言与翻译规则来自数据库系统设置（setting 表）；未设置时默认开启、目标语言跟随界面语言、规则用内置默认规则
// 标题和正文分两次调用，纯文本进、纯文本出，不要求模型输出 JSON；源语言启发式检测，原文已是目标语言时跳过
import settingService from './setting-service';
import { settingConst } from '../const/entity-const';

const MAX_SUBJECT_LENGTH = 500;
const MAX_TEXT_LENGTH = 8000;
const DETECT_TEXT_LENGTH = 2000;
const DEFAULT_TRANSLATE_RULE = 'Only output the translated text, without any explanation. Keep URLs, email addresses, numbers, and verification codes unchanged.  Preserve line breaks. If the text is already in the target language, return it unchanged. Do not expand or add content.';

const TARGET_LANG_NAMES = {
    'zh-CN': '简体中文',
    zh: '简体中文',
    en: 'English',
    'en-US': 'English',
	ja: '日本語',
	ko: '한국어'
};
// 启发式检测源语言
function detectSourceLang(sample) {
	const text = String(sample || '').slice(0, DETECT_TEXT_LENGTH);
	if (/[\u3040-\u30ff]/.test(text)) return 'ja';
	if (/[\uac00-\ud7af]/.test(text)) return 'ko';
	if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
	if (/[\u0400-\u04ff]/.test(text)) return 'ru';
	return 'en';
}

// 正文只有 HTML 时，去掉标签得到纯文本再翻译，避免把 HTML 标签交给模型
function stripHtml(html) {
    return String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<(br|p|div|tr|li|h[1-6])[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n+/g, '\n')
        .trim();
}

// 翻译一段纯文本，只取模型返回的 response 文本；模型返回为空时用原文兜底，不再把原始输出当作结构化结果解析
async function translateText(c, model, text, rule, targetName) {
    const response = await c.env.ai.run(model, {
        messages: [
            {
                role: 'system',
                content: rule + '\n\nTranslate the following text into ' + targetName + '.'
            },
            {
                role: 'user',
                content: text
            }
        ]
    });
    const translated = String((response && response.response) || '').trim();
    return translated || text;
}

class MailTranslateService {
    
    async translate(c, input) {
		input = input || {};
        const setting = await settingService.query(c).catch(() => null);
		if (setting && setting.mailTranslate === settingConst.mailTranslate.CLOSE) throw new Error('mail translate is disabled');
		const mailTranslateTargetLang = (setting && setting.mailTranslateTargetLang) || settingConst.mailTranslateTargetLang.AUTO;
		const mailTranslateRule = (setting && setting.mailTranslateRule) || '';
		const rule = String(mailTranslateRule || '').trim() || DEFAULT_TRANSLATE_RULE;
        let targetLang = mailTranslateTargetLang;
		if (targetLang === 'auto') targetLang = String(input.targetLang || '');
		if (!TARGET_LANG_NAMES[targetLang]) targetLang = 'zh-CN';
        const targetName = TARGET_LANG_NAMES[targetLang];
		const targetCode = targetLang === 'zh-CN' ? 'zh' : targetLang === 'en-US' ? 'en' : targetLang;
        const subject = String(input.subject || '').slice(0, MAX_SUBJECT_LENGTH).trim();
        let text = String(input.text || '').trim();
        if (!text && input.html) {
            text = stripHtml(input.html);
        }
        text = text.slice(0, MAX_TEXT_LENGTH);
        if (!subject && !text) {
            throw new Error('nothing to translate');
        }
		const sourceLang = detectSourceLang(subject + '\n' + text);
		if (sourceLang && sourceLang === targetCode) return { status: 'skipped', reason: 'same_language', sourceLang, subject, text, targetLang };
        // 与 ai-service.js 完全相同的模型来源：部署配置 ai_model，未配置时沿用其默认模型
        const model = c.env.ai_model || '@cf/meta/llama-3.1-8b-instruct-fast';
        let translatedSubject = subject ? await translateText(c, model, subject, rule, targetName) : '';
        const translatedText = text ? await translateText(c, model, text, rule, targetName) : '';
		if (text.length >= 20 && translatedText.length > text.length * 3) throw new Error('translated text is abnormally long');
		if (translatedSubject.length > subject.length * 3 ||  translatedSubject.length > 300) translatedSubject = subject;
        return {
			status: 'ok',
            subject: translatedSubject || subject,
            text: translatedText || text,
			sourceLang,
            targetLang
        };
    }
}

export default new MailTranslateService();
