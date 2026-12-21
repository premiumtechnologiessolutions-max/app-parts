import {createApi} from './server.mjs';
import {createAuthenticator} from './auth.mjs';
import {createVehicleRoute} from './vehicle-route.mjs';
import {createVehicleService} from './vehicle-service.mjs';
import {createVehicleRepository} from './vehicle-repository.mjs';
import {createGarageRoute} from './garage-route.mjs';
import {createGarageService} from './garage-service.mjs';
import {createGarageRepository} from './garage-repository.mjs';
export function createApplication({client,verifyToken,findAccount,logger}){
 if(typeof client?.query!=='function'||typeof verifyToken!=='function'||typeof findAccount!=='function')throw new TypeError('Missing application dependencies');
 const authenticate=createAuthenticator({verifyToken,findAccount});
 const vehicles=createVehicleService(createVehicleRepository(client));
 const vehicleRoute=createVehicleRoute({authenticate,vehicles});
 const garageRoute=createGarageRoute({authenticate,garage:createGarageService(createGarageRepository(client))});
 return createApi({logger,route:async req=>(await garageRoute(req))??(await vehicleRoute(req))});
}
