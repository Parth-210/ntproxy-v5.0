// The welcome email a professor gets once, after their first login. Tables and inline styles, because that is all Gmail and Outlook understand.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const step = (n, title, words, last) => `<tr><td valign="top" width="40" style="padding:0 0 ${last ? 0 : 22}px"><div class="box num" style="width:40px;height:40px;border-radius:20px;background:#e9f5fc;color:#023047;font-size:17px;line-height:40px;font-weight:700;text-align:center">${n}</div></td>
<td valign="top" style="padding:0 0 ${last ? 0 : 22}px 16px"><div class="ink" style="font-size:17px;line-height:24px;font-weight:650;color:#10191f">${title}</div><div class="mut" style="margin-top:3px;font-size:15px;line-height:22px;color:#5b5b61">${words}</div></td></tr>`;
const html = (name, site, host) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>Welcome to NTProxy</title>
<style>@media (prefers-color-scheme:dark){.bg{background:#000!important}.card{background:#1c1c1e!important;border-color:#2f2f33!important}.ink{color:#f5f5f7!important}.mut{color:#aeaeb4!important}.box{background:#0d3850!important}.num{color:#fff!important}.go{background:#fff!important}.go a{color:#10191f!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#f5f5f7">
<div style="display:none;max-height:0;overflow:hidden">Attendance now takes a screen and one password.</div>
<table class="bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"><tr><td align="center" style="padding:28px 16px">
<table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e5ea;border-radius:28px;border-collapse:separate;overflow:hidden">
<tr><td align="center" bgcolor="#023047" style="padding:44px 28px 40px;background:#023047;background-image:linear-gradient(160deg,#0b4a69,#023047 70%);border-radius:27px 27px 0 0">
<img src="${site}/img/icon-192.png" width="76" height="76" alt="" style="display:block;border:0">
<div style="margin-top:22px;font-size:16px;line-height:22px;color:#a9dcf8">Welcome to NTProxy</div>
<div style="margin-top:4px;font-size:30px;line-height:37px;font-weight:700;letter-spacing:-.5px;color:#ffffff">${esc(name)}</div>
</td></tr>
<tr><td style="padding:32px 28px 36px">
<div class="ink" style="font-size:17px;line-height:26px;color:#10191f">It's lovely to have you here. From now on, attendance takes a screen and one password.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px">
${step(1, 'Choose your projector password', 'Once, on your own computer. It is the only thing to remember.')}
${step(2, 'Type it on the classroom PC', `Open <b style="font-weight:600">${host}/projector</b> and choose your class.`)}
${step(3, 'Students scan, and you teach', 'Whoever scans is marked present. No class list needed: your first session makes it.', true)}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:32px"><tr><td class="go" align="center" bgcolor="#023047" style="background:#023047;border-radius:28px"><a href="${site}" style="display:block;padding:16px 24px;font-size:17px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none">Set my password</a></td></tr></table>
<div class="mut" style="margin-top:24px;font-size:14px;line-height:21px;color:#5b5b61;text-align:center">Stuck? Press Report a problem on any page.</div>
</td></tr></table>
<div class="mut" style="margin-top:20px;font-size:14px;line-height:21px;color:#6b6b72">Have a wonderful semester!</div>
<div class="mut" style="margin-top:4px;font-size:13px;line-height:20px;color:#6b6b72">Trusted by <b style="font-weight:600">IIIT Surat</b></div>
</td></tr></table></body></html>`;
module.exports = (name, site) => { const host = site.replace(/^https?:\/\//, ''); return { subject: 'Welcome to NTProxy', html: html(name, site, host),
  text: `Welcome to NTProxy, ${name}!\n\nIt's lovely to have you here. From now on, attendance takes a screen and one password.\n\n1. Choose your projector password, once, on your own computer: ${site}\n2. Type it on the classroom PC: open ${host}/projector and choose your class.\n3. Students scan, and you teach. Whoever scans is marked present. No class list needed: your first session makes it.\n\nStuck? Press Report a problem on any page.\n\nHave a wonderful semester!` }; };
