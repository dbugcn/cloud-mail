// 邮件翻译服务：复用 Workers AI 绑定（c.env.ai）与 ai-service.js 同款模型配置
// 开关：环境变量 enable_mail_translate（wrangler.toml [vars]，默认开启，设为 false / 0 / off 关闭）
// 目标语言默认简体中文，前端按当前界面语言传入 zh-CN / en；源语言由模型自动识别

const DEFAULT_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';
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

// 模型可能用 ```json 包裹结果，尽量解析出 JSON，解析失败返回 null
function parseJsonResponse(text) {
    const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    try {
        return JSON.parse(cleaned);
    } catch (e) {
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) {
            try {
                return JSON.parse(cleaned.slice(start, end + 1));
            } catch (ignored) {
                return null;
            }
        }
        return null;
    }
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
        const model = c.env.ai_model || DEFAULT_MODEL;
        const response = await c.env.ai.run(model, {
            messages: [
                {
                    role: 'system',
                    content: 'You are a professional email translator. Translate the email into ' + targetName + '. Detect the source language automatically. Keep the original tone and line breaks. Do not translate URLs, email addresses, code, or verification codes. Do not add any explanation. Reply with JSON only: {"subject": "...", "text": "...", "sourceLang": "<language code>"}. If the email is already in ' + targetName + ', return it unchanged.'
                },
                {
                    role: 'user',
                    content: 'Subject: ' + subject + '\n\nBody:\n' + text
                }
            ]
        });
        const parsed = parseJsonResponse(response && response.response);
        return {
            subject: (parsed && parsed.subject) || subject,
            text: (parsed && parsed.text) || (response && response.response) || text,
            sourceLang: (parsed && parsed.sourceLang) || '',
            targetLang
        };
    }
}

export default new MailTranslateService();
