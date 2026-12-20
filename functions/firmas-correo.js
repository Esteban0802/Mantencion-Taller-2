const fs=require('node:fs');
const path=require('node:path');
const CID='logo-vectaria-firma@vectaria.cl';
const LOGO_PUBLICO='https://app.vectaria.cl/img/vectaria-logo-official.png';
function firmaCorreo(tipo='administracion',logo=LOGO_PUBLICO){
 if(!['administracion','notificaciones'].includes(tipo))throw Error('Firma desconocida');
 const notificaciones=tipo==='notificaciones';
 const email=notificaciones?'notificaciones@vectaria.cl':'admin@vectaria.cl';
 const rol=notificaciones?'Notificaciones de programación':'Administración';
 return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;max-width:620px;border-top:1px solid #dfe7ee;margin-top:24px;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;color:#10243b"><tr><td style="padding-top:20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td width="40%" valign="middle" bgcolor="#0b1d33" style="width:40%;padding:14px 10px;border-radius:8px;border-bottom:3px solid #9bea20"><a href="https://vectaria.cl" style="text-decoration:none"><img src="${logo}" alt="Vectaria — Tu operación, en una misma dirección." width="226" border="0" style="display:block;width:100%;max-width:226px;height:auto;border:0"></a></td><td valign="middle" style="padding-left:20px"><p style="margin:0 0 5px;font-size:18px;font-weight:700;line-height:1.3;color:#10243b">Vectaria</p><p style="margin:0 0 9px;font-size:14px;line-height:1.4;color:#4b627a">${rol}</p><p style="margin:0 0 12px;font-size:13px;line-height:1.4"><a href="mailto:${email}" style="color:#0078d6;text-decoration:none">${email}</a></p><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="16" height="3" bgcolor="#29c9ef"></td><td width="16" height="3" bgcolor="#9bea20"></td></tr></table><p style="margin:10px 0 0;font-size:12px;line-height:1.7"><a href="https://vectaria.cl" style="color:#526b83;text-decoration:none">www.vectaria.cl</a><br><a href="https://app.vectaria.cl" style="color:#526b83;text-decoration:none">Acceder a Vectaria ↗</a></p></td></tr></table></td></tr>${notificaciones?'<tr><td style="padding-top:20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td bgcolor="#f1f7fd" style="padding:12px 15px;border-left:3px solid #008fee;font-size:12px;line-height:1.6;color:#355775"><strong>¿Tienes una consulta sobre tu programación?</strong><br>Responde a este correo. Tu respuesta llegará al Planificador.</td></tr></table></td></tr>':''}</table>`;
}
function firmarProgramacion(mensaje){
 return {...mensaje,
  html:mensaje.html+firmaCorreo('notificaciones','cid:'+CID),
  text:mensaje.text+'\n\nVectaria · Notificaciones de programación\nTu operación, en una misma dirección.\nnotificaciones@vectaria.cl\nhttps://vectaria.cl · https://app.vectaria.cl\nPara consultas sobre tu programación, responde a este correo. Tu respuesta llegará al Planificador.',
  attachments:[{filename:'vectaria-logo.png',content:fs.readFileSync(path.join(__dirname,'assets/vectaria-logo-firma.png')),contentType:'image/png',contentDisposition:'inline',cid:CID}]
 };
}
module.exports={firmaCorreo,firmarProgramacion,CID,LOGO_PUBLICO};
