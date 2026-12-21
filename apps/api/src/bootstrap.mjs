import {readConfig} from './config.mjs';
import {createApplication} from './application.mjs';
import {createAccountLookup} from './identity-repository.mjs';
import {Pool} from 'pg';
import {createRemoteJWKSet,jwtVerify,errors} from 'jose';
const config=readConfig(process.env);
const pool=new Pool({connectionString:config.databaseUrl,max:10,connectionTimeoutMillis:5000,statement_timeout:5000});
const jwks=createRemoteJWKSet(new URL(config.jwksUrl),{timeoutDuration:5000});
const verifyToken=async token=>{
 try{const {payload}=await jwtVerify(token,jwks,{issuer:config.issuer,audience:config.audience,algorithms:['RS256'],requiredClaims:['exp','sub','iss','aud']});return payload;}
 catch(e){if(e instanceof errors.JWTExpired||e instanceof errors.JWTClaimValidationFailed||e instanceof errors.JWSSignatureVerificationFailed||e instanceof errors.JWSInvalid||e instanceof errors.JWTInvalid||e instanceof errors.JOSEAlgNotAllowed||e instanceof errors.JWKSNoMatchingKey)return null;throw e;}
};
const server=createApplication({client:pool,verifyToken,findAccount:createAccountLookup(pool,config.issuer)});
server.requestTimeout=10000;server.headersTimeout=5000;
try{await pool.query('SELECT 1');await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,'127.0.0.1',resolve);});}
catch(e){await pool.end();throw e;}
let stopping=false;
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{if(stopping)return;stopping=true;server.close(async()=>{await pool.end();});});
