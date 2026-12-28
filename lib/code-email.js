// The sign-in code email: subject, plain words, and the designed version. Tables and inline styles, because that is all Gmail and Outlook understand.
const html = (code, site) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${code} is your NTProxy code</title>
<style>@media (prefers-color-scheme:dark){.bg{background:#000!important}.card{background:#1c1c1e!important;border-color:#2f2f33!important}.ink{color:#f5f5f7!important}.mut{color:#aeaeb4!important}.box{background:#0d3850!important}.num{color:#fff!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#f5f5f7">
<div style="display:none;max-height:0;overflow:hidden">It works for 10 minutes. Don't share it with anyone.</div>
<table class="bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"><tr><td align="center" style="padding:28px 16px">
<table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;background:#ffffff;border:1px solid #e5e5ea;border-radius:24px"><tr><td align="center" style="padding:36px 24px 32px">
<img src="${site}/img/icon-192.png" width="64" height="64" alt="" style="display:block;border:0">
<div class="ink" style="margin-top:14px;font-size:22px;line-height:28px;font-weight:700;letter-spacing:-.3px;color:#023047">NT<span class="mut" style="color:#667085">Proxy</span></div>
<div class="mut" style="margin-top:26px;font-size:16px;line-height:24px;color:#5b5b61">Your login code</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr><td class="box num" align="center" style="padding:16px ${code.length > 4 ? '18px 16px 22px' : '24px 16px 36px'};background:#e9f5fc;border-radius:18px;font-size:${code.length > 4 ? 28 : 44}px;line-height:52px;font-weight:700;letter-spacing:${code.length > 4 ? 4 : 12}px;color:#023047">${code}</td></tr></table>
<div class="ink" style="margin-top:14px;font-size:15px;line-height:22px;font-weight:600;color:#10191f">Works for 10 minutes</div>
<div class="mut" style="margin-top:26px;font-size:14px;line-height:21px;color:#5b5b61">Don't share it with anyone.<br>If you didn't ask for it, ignore this email.</div>
</td></tr></table>
<div class="mut" style="margin-top:18px;font-size:13px;line-height:20px;color:#6b6b72">Trusted by <b style="font-weight:600">IIIT Surat</b></div>
</td></tr></table></body></html>`;
module.exports = (code, site) => ({ subject: `${code} is your NTProxy code`, text: `Your NTProxy code is ${code}\n\nIt works for 10 minutes. Don't share it with anyone.\nIf you didn't ask for it, ignore this email.`, html: html(code, site) });
