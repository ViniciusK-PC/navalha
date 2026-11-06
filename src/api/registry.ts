import * as authActions from "@/api/modules/auth/actions";
import * as authInvite from "@/api/modules/auth/invite-actions";
import * as authPages from "@/api/modules/auth/pages";
import * as bookingActions from "@/api/modules/booking/actions";
import * as bookingPages from "@/api/modules/booking/pages";
import * as cashActions from "@/api/modules/cash/actions";
import * as cashPages from "@/api/modules/cash/pages";
import * as clientsActions from "@/api/modules/clients/actions";
import * as clientsPages from "@/api/modules/clients/pages";
import * as clubActions from "@/api/modules/club/actions";
import * as clubPages from "@/api/modules/club/pages";
import * as commissionsActions from "@/api/modules/commissions/actions";
import * as commissionsPages from "@/api/modules/commissions/pages";
import * as communicationActions from "@/api/modules/communication/actions";
import * as communicationPages from "@/api/modules/communication/pages";
import * as dashboardPages from "@/api/modules/dashboard/pages";
import * as demoActions from "@/api/modules/demo/actions";
import * as devPages from "@/api/modules/dev/pages";
import * as financeActions from "@/api/modules/finance/actions";
import * as financePages from "@/api/modules/finance/pages";
import * as loyaltyActions from "@/api/modules/loyalty/actions";
import * as loyaltyPages from "@/api/modules/loyalty/pages";
import * as notificationsActions from "@/api/modules/notifications/actions";
import * as notificationsPages from "@/api/modules/notifications/pages";
import * as onboardingActions from "@/api/modules/onboarding/actions";
import * as onboardingPages from "@/api/modules/onboarding/pages";
import * as ordersActions from "@/api/modules/orders/actions";
import * as ordersPages from "@/api/modules/orders/pages";
import * as panelPages from "@/api/modules/panel/pages";
import * as platformActions from "@/api/modules/platform/actions";
import * as platformPages from "@/api/modules/platform/pages";
import * as portalActions from "@/api/modules/portal/actions";
import * as portalPages from "@/api/modules/portal/pages";
import * as productsActions from "@/api/modules/products/actions";
import * as productsPages from "@/api/modules/products/pages";
import * as profileActions from "@/api/modules/profile/actions";
import * as queueActions from "@/api/modules/queue/actions";
import * as queuePages from "@/api/modules/queue/pages";
import * as reviewsActions from "@/api/modules/reviews/actions";
import * as reviewsPages from "@/api/modules/reviews/pages";
import * as sessionPages from "@/api/modules/session/pages";
import * as schedulingActions from "@/api/modules/scheduling/actions";
import * as schedulingPages from "@/api/modules/scheduling/pages";
import * as servicesActions from "@/api/modules/services/actions";
import * as servicesPages from "@/api/modules/services/pages";
import * as settingsActions from "@/api/modules/settings/actions";
import * as settingsPages from "@/api/modules/settings/pages";
import * as teamActions from "@/api/modules/team/actions";
import * as teamPages from "@/api/modules/team/pages";
import * as viewAsActions from "@/api/modules/view-as/actions";
import * as reportsPages from "@/api/modules/reports/pages";

/**
 * Tudo que a API oferece. Cada função exportada de um módulo vira um endereço:
 *   POST /api/v1/<módulo>/<função>   (corpo: { "args": [ ...argumentos ] })
 * Para expor algo novo, exporte uma função async do módulo (e nada mais — o que não for público fica
 * em arquivos internos como queries.ts e server.ts).
 */
export const modules = {
  auth: { ...authActions, ...authInvite, ...authPages },
  booking: { ...bookingActions, ...bookingPages },
  cash: { ...cashActions, ...cashPages },
  clients: { ...clientsActions, ...clientsPages },
  club: { ...clubActions, ...clubPages },
  commissions: { ...commissionsActions, ...commissionsPages },
  communication: { ...communicationActions, ...communicationPages },
  dashboard: { ...dashboardPages },
  demo: { ...demoActions },
  dev: { ...devPages },
  finance: { ...financeActions, ...financePages },
  loyalty: { ...loyaltyActions, ...loyaltyPages },
  notifications: { ...notificationsActions, ...notificationsPages },
  onboarding: { ...onboardingActions, ...onboardingPages },
  orders: { ...ordersActions, ...ordersPages },
  panel: { ...panelPages },
  platform: { ...platformActions, ...platformPages },
  portal: { ...portalActions, ...portalPages },
  products: { ...productsActions, ...productsPages },
  profile: { ...profileActions },
  queue: { ...queueActions, ...queuePages },
  reviews: { ...reviewsActions, ...reviewsPages },
  scheduling: { ...schedulingActions, ...schedulingPages },
  services: { ...servicesActions, ...servicesPages },
  session: { ...sessionPages },
  settings: { ...settingsActions, ...settingsPages },
  team: { ...teamActions, ...teamPages },
  viewAs: { ...viewAsActions },
  reports: { ...reportsPages },
} as const;

export type Api = typeof modules;
