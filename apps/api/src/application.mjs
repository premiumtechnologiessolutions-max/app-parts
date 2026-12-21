import {createApi} from './server.mjs';
import {createAuthenticator} from './auth.mjs';
import {createVehicleRoute} from './vehicle-route.mjs';
import {createVehicleService} from './vehicle-service.mjs';
import {createVehicleRepository} from './vehicle-repository.mjs';
export function createApplication({client,verifyToken,findAccount,logger}){
 if(typeof client?.query!=='function'||typeof verifyToken!=='function'||typeof findAccount!=='function')throw new TypeError('Missing application dependencies');
 const authenticate=createAuthenticator({verifyToken,findAccount});
 const vehicles=createVehicleService(createVehicleRepository(client));
 return createApi({logger,route:createVehicleRoute({authenticate,vehicles})});
}
