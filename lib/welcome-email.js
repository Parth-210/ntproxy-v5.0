// The welcome email a professor gets once, after their first login. The walkthrough has just shown them the steps, so it has
// only what they still ask, where the student list comes from, and a full dashboard to look around in. Tables and inline styles, because that is all Gmail and Outlook understand.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const HELP = 'ui24cs57@iiitsurat.ac.in'; // replies go here, because nobody reads the address this is sent from
// A picture, what it is, and one button. The picture opens the same page as the button, because people press pictures.
const part = (to, img, alt, title, words, go, first) => `<a href="${to}"><img class="pic" src="${img}" width="496" alt="${alt}" style="display:block;box-sizing:border-box;width:100%;height:auto;border:1px solid #e5e5ea;border-radius:18px;background:#f5f5f7"></a>
<div class="ink" style="margin-top:26px;font-size:26px;line-height:33px;font-weight:700;letter-spacing:-.5px;color:#10191f">${title}</div><div class="mut" style="margin-top:10px;font-size:17px;line-height:27px;color:#5b5b61">${words}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td class="${first ? 'go' : 'go2'}" align="center" bgcolor="${first ? '#023047' : '#c9eafa'}" style="background:${first ? '#023047' : '#c9eafa'};border-radius:29px"><a href="${to}" style="display:block;padding:17px 20px;font-size:17px;line-height:24px;font-weight:600;color:${first ? '#ffffff' : '#023047'};text-decoration:none">${go}</a></td></tr></table>`;
const html = (name, site) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>Welcome to NTProxy</title>
<style>@media (min-width:600px){.out{padding:36px 16px!important}.card{border:1px solid #e5e5ea!important;border-radius:28px!important}.top{border-radius:27px 27px 0 0!important}.in{padding:32px 32px 40px!important}}@media (prefers-color-scheme:dark){.bg{background:#000!important}.card{background:#1c1c1e!important;border-color:#2f2f33!important}.ink{color:#f5f5f7!important}.line{background:#3a3a3f!important}.mut{color:#aeaeb4!important}.go{background:#fff!important}.go a{color:#10191f!important}.go2{background:#0d3850!important}.go2 a{color:#b5e0f8!important}.help{background:#0d3850!important}.help a{color:#8fd3fa!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#f5f5f7">
<div style="display:none;max-height:0;overflow:hidden">No student list? No problem. Just start your first session.</div>
<table class="bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"><tr><td class="out" align="center" style="padding:0 0 32px">
<table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-collapse:separate;overflow:hidden">
<tr><td class="top" align="center" bgcolor="#023047" style="padding:30px 24px 30px;background:#023047;background-image:linear-gradient(160deg,#0b4a69,#023047 70%)">
<img src="${site}/img/icon-192.png" width="64" height="64" alt="" style="display:block;border:0">
<div style="margin-top:14px;font-size:16px;line-height:22px;color:#a9dcf8">Welcome to NTProxy</div>
<div style="margin-top:3px;font-size:${name.length > 21 ? 24 : 29}px;line-height:${name.length > 21 ? 31 : 36}px;font-weight:700;letter-spacing:-.5px;color:#ffffff;text-wrap:balance">${esc(name)}</div>
</td></tr>
<tr><td class="in" style="padding:24px 20px 32px">
${part(site + '/demo/no-list', site + '/img/mail-no-list.png', 'A QR on the screen and the class list it filled', 'No student list?<br>No problem.', 'Just start your first session. Everyone who scans is added to your class.', 'See how, in 20 seconds', true)}
<div class="line" style="height:1px;line-height:1px;font-size:1px;margin:44px 0;background:#e5e5ea">&nbsp;</div>
${part(site + '/demo/professor?dashboard', site + '/img/mail-dashboard.png', 'A class with its attendance chart', 'Try a full dashboard', 'A demo with made-up students. Press anything, nothing is saved.', 'Open the demo dashboard')}
<div class="mut" style="margin-top:44px;font-size:15px;line-height:22px;color:#5b5b61;text-align:center">Stuck? Press Report a problem on any page.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td class="help" align="center" bgcolor="#e4f4fc" style="padding:22px 16px;background:#e4f4fc;border-radius:20px"><div class="ink" style="font-size:15px;line-height:22px;color:#10191f">Any issues? Just reply to this email,<br>or write to</div><a href="mailto:${HELP}" style="display:inline-block;margin-top:3px;font-size:16px;line-height:24px;font-weight:700;color:#0a6da9;text-decoration:none">${HELP}</a></td></tr></table>
</td></tr></table>
<div class="mut" style="margin-top:20px;font-size:14px;line-height:21px;color:#6b6b72">Have a wonderful semester!</div>
<div class="mut" style="margin-top:4px;font-size:13px;line-height:20px;color:#6b6b72">Trusted by <b style="font-weight:600">IIIT Surat</b></div>
</td></tr></table></body></html>`;
module.exports = (name, site) => ({ subject: 'Welcome to NTProxy', replyTo: HELP, html: html(name, site),
  text: `Welcome to NTProxy, ${name}!\n\nNo student list? No problem. Just start your first session. Everyone who scans is added to your class.\n\nSee how, in 20 seconds: ${site}/demo/no-list\n\nTry a full dashboard, with made-up students. Press anything, nothing is saved: ${site}/demo/professor?dashboard\n\nStuck? Press Report a problem on any page.\n\nAny issues? Just reply to this email, or write to ${HELP}\n\nHave a wonderful semester!` });
