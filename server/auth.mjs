import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';

export function hashPassword(password){
  const salt=randomBytes(16);
  const hash=scryptSync(password,salt,64);
  return 'scrypt$'+salt.toString('base64url')+'$'+hash.toString('base64url');
}
export function verifyPassword(password,stored){
  try{
    const [scheme,salt,hash]=String(stored||'').split('$');
    if(scheme!=='scrypt'||!salt||!hash)return false;
    const expected=Buffer.from(hash,'base64url');
    const actual=scryptSync(password,Buffer.from(salt,'base64url'),expected.length);
    return actual.length===expected.length&&timingSafeEqual(actual,expected);
  }catch{return false}
}
export function validateUsername(value){
  const username=String(value??'').trim();
  if(!/^[A-Za-z0-9_\u4e00-\u9fff]{2,20}$/.test(username))throw new Error('用户名需为 2-20 位中文、字母、数字或下划线');
  return username;
}
export function validateDisplayName(value){
  const name=String(value??'').trim().replace(/\s+/g,' ');
  if(!name||name.length>20||/[<>\u0000-\u001f]/.test(name))throw new Error('昵称需为 1-20 个字，不能包含尖括号');
  return name;
}
export function validatePassword(value){
  const password=String(value??'');
  if(password.length<8||password.length>128)throw new Error('密码长度需为 8-128 位');
  return password;
}
