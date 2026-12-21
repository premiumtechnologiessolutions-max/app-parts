import {createApi} from './server.mjs';
import {createAuthenticator} from './auth.mjs';
import {createVehicleRoute} from './vehicle-route.mjs';
import {createVehicleService} from './vehicle-service.mjs';
import {createVehicleRepository} from './vehicle-repository.mjs';
import {createGarageRoute} from './garage-route.mjs';
import {createGarageService} from './garage-service.mjs';
import {createGarageRepository} from './garage-repository.mjs';
import {createMaintenanceService} from './maintenance.mjs';
import {createMaintenanceRoute} from './maintenance-route.mjs';
import {createCatalogRoute} from './catalog-route.mjs';
import {createPartsRoute} from './parts-route.mjs';
import {createOffersRoute} from './offers-route.mjs';
import {createSupplierRoute} from './supplier-route.mjs';
import {createSupplierService} from './supplier-service.mjs';
export function createApplication({client,verifyToken,findAccount,logger}){
 if(typeof client?.query!=='function'||typeof verifyToken!=='function'||typeof findAccount!=='function')throw new TypeError('Missing application dependencies');
 const authenticate=createAuthenticator({verifyToken,findAccount});
 const vehicles=createVehicleService(createVehicleRepository(client));
 const vehicleRoute=createVehicleRoute({authenticate,vehicles});
 const garageRoute=createGarageRoute({authenticate,garage:createGarageService(createGarageRepository(client))});
 const maintenanceRoute=createMaintenanceRoute({authenticate,maintenance:createMaintenanceService(client)});
 const catalogRoute=createCatalogRoute({client});
 const partsRoute=createPartsRoute({client});
 const offersRoute=createOffersRoute({client});
 const supplierRoute=createSupplierRoute({authenticate,supplier:createSupplierService(client)});
 return createApi({logger,route:async req=>(await supplierRoute(req))??(await offersRoute(req))??(await partsRoute(req))??(await catalogRoute(req))??(await maintenanceRoute(req))??(await garageRoute(req))??(await vehicleRoute(req))});
}
