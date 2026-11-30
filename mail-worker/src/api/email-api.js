import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import userContext from '../security/user-context';
import attService from '../service/att-service';
import mailTranslateService from '../service/mail-translate-service';

app.get('/email/list', async (c) => {
    const data = await emailService.list(c, c.req.query(), userContext.getUserId(c));
    return c.json(result.ok(data));
});

app.get('/email/latest', async (c) => {
    const list = await emailService.latest(c, c.req.query(), userContext.getUserId(c));
    return c.json(result.ok(list));
});

app.delete('/email/delete', async (c) => {
    await emailService.delete(c, c.req.query(), userContext.getUserId(c));
    return c.json(result.ok());
});

app.get('/email/attList', async (c) => {
    const attList = await attService.list(c, c.req.query(), userContext.getUserId(c));
    return c.json(result.ok(attList));
});

app.post('/email/send', async (c) => {
    const email = await emailService.send(c, await c.req.json(), userContext.getUserId(c));
    return c.json(result.ok(email));
});

app.put('/email/read', async (c) => {
    await emailService.read(c, await c.req.json(), userContext.getUserId(c));
    return c.json(result.ok());
});

// 邮件翻译：复用详情页已解析的标题与正文，调用 Workers AI 翻译（见 mail-translate-service.js）
app.post('/email/translate', async (c) => {
    try {
        const data = await mailTranslateService.translate(c, await c.req.json());
        return c.json(result.ok(data));
    } catch (e) {
        return c.json(result.fail(e.message || 'translate failed'));
    }
});
