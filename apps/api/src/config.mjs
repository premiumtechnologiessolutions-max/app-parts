export function readConfig(env){
 const required=k=>{const v=env[k];if(typeof v!=='string'||!v.trim())throw new Error('Missing '+k);return v;};
 const https=k=>{const u=new URL(required(k));if(u.protocol!=='https:'||u.username||u.password||u.hash)throw new Error('Invalid '+k);return u.href;};
 const databaseUrl=required('DATABASE_URL');if(!['postgres:','postgresql:'].includes(new URL(databaseUrl).protocol))throw new Error('Invalid DATABASE_URL');
 const issuer=required('OIDC_ISSUER');https('OIDC_ISSUER');
 const port=Number(env.PORT??3000);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
 return {databaseUrl,issuer,jwksUrl:https('OIDC_JWKS_URL'),audience:required('OIDC_AUDIENCE'),port};
}
