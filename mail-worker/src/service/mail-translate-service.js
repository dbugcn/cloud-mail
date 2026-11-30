// 邮件翻译服务：模型来源与验证码识别（ai-service.js）完全相同，不新增环境变量、不写死其他模型
// 模型取部署配置 c.env.ai_model，未配置时沿用 ai-service 现有的回退逻辑
// 开关：环境变量 enable_mail_translate（默认开启，设为 false / 0 / off 关闭）
// 标题和正文分两次调用，纯文本进、纯文本出，不要求模型输出 JSON；源语言由模型自动识别，目标语言默认简体中文，前端按当前界面语言传入 zh-CN / en

const MAX_SUBJECT_LENGTH = 500;
const MAX_TEXT_LENGTH = 8000;

const TARGET_LANG_NAMES = {
    'zh-CN': '简体中文',
    zh: '简体中文',
    en: 'English',
    'en-US': 'English'
};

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
async function translateText(c, model, text, targetName) {
    const response = await c.env.ai.run(model, {
        messages: [
            {
                role: 'system',
                content: 'You are a professional email translator. Translate the following text into ' + targetName + '. Output only the translated text, nothing else. Preserve line breaks. Keep URLs, email addresses, numbers, and verification codes unchanged. Do not add any explanation. If the text is already in ' + targetName + ', return it unchanged.'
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
    isEnabled(c) {
        const value = String(c.env.enable_mail_translate ?? 'true').trim().toLowerCase();
        return value !== 'false' && value !== '0' && value !== 'off';
    }

    async translate(c, input) {
        input = input || {};
        if (!this.isEnabled(c)) {
            throw new Error('mail translate is disabled');
        }
        const targetLang = TARGET_LANG_NAMES[input.targetLang] ? input.targetLang : 'zh-CN';
        const targetName = TARGET_LANG_NAMES[targetLang];
        const subject = String(input.subject || '').slice(0, MAX_SUBJECT_LENGTH).trim();
        let text = String(input.text || '').trim();
        if (!text && input.html) {
            text = stripHtml(input.html);
        }
        text = text.slice(0, MAX_TEXT_LENGTH);
        if (!subject && !text) {
            throw new Error('nothing to translate');
        }
        // 与 ai-service.js 完全相同的模型来源：部署配置 ai_model，未配置时沿用其默认模型
        const model = c.env.ai_model || '@cf/meta/llama-3.1-8b-instruct-fast';
        const translatedSubject = subject ? await translateText(c, model, subject, targetName) : '';
        const translatedText = text ? await translateText(c, model, text, targetName) : '';
        return {
            subject: translatedSubject || subject,
            text: translatedText || text,
            targetLang
        };
    }
}

export default new MailTranslateService();
