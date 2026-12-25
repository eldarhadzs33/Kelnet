/**
 * Bosnian UI labels for domain enums. Kept in one place so every screen speaks the same language.
 * Uses plain string unions so it can be imported from client and server code alike.
 */
import type {
  BillStatus,
  ModuleType,
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PreparationStation,
  RestaurantStatus,
  ServiceRequestReason,
  SubscriptionStatus,
  UserRole,
} from "@/generated/prisma/enums";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Narudžba poslana",
  ACCEPTED: "Narudžba prihvaćena",
  IN_PREPARATION: "U pripremi",
  READY: "Spremna",
  DELIVERED: "Dostavljena",
  REJECTED: "Odbijena",
  CANCELLED: "Otkazana",
};

/** Short staff-facing variant. */
export const ORDER_STATUS_SHORT: Record<OrderStatus, string> = {
  PENDING: "Nova",
  ACCEPTED: "Prihvaćena",
  IN_PREPARATION: "U pripremi",
  READY: "Spremna",
  DELIVERED: "Dostavljena",
  REJECTED: "Odbijena",
  CANCELLED: "Otkazana",
};

export const ITEM_STATUS_LABEL: Record<OrderItemStatus, string> = {
  PENDING: "Čeka odobrenje",
  QUEUED: "Na čekanju",
  IN_PROGRESS: "U pripremi",
  READY: "Spremno",
  DELIVERED: "Dostavljeno",
  CANCELLED: "Otkazano",
};

export const STATION_LABEL: Record<PreparationStation, string> = {
  KITCHEN: "Kuhinja",
  BAR: "Šank",
  WAITER: "Konobar",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Gotovina",
  CARD: "Kartica",
};

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  OPEN: "Otvoren",
  PAYMENT_REQUESTED: "Zatražen račun",
  PAID: "Plaćen",
  CANCELLED: "Poništen",
};

export const SERVICE_REASON_LABEL: Record<ServiceRequestReason, string> = {
  ADDITIONAL_ORDER: "Dodatna narudžba",
  MENU_QUESTION: "Pitanje o meniju",
  NEED_HELP: "Potrebna pomoć",
  OTHER: "Ostalo",
};

export const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: "Super administrator",
  MANAGER: "Menadžer",
  WAITER: "Konobar",
  KITCHEN: "Kuhinja",
  BAR: "Šank",
};

export const RESTAURANT_STATUS_LABEL: Record<RestaurantStatus, string> = {
  ACTIVE: "Aktivan",
  INACTIVE: "Neaktivan",
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIAL: "Probni period",
  ACTIVE: "Aktivna",
  PAST_DUE: "Kasni plaćanje",
  CANCELLED: "Otkazana",
  EXPIRED: "Istekla",
};

export const MODULE_LABEL: Record<ModuleType, { name: string; description: string }> = {
  CORE_ORDERING: {
    name: "Osnovno naručivanje",
    description: "QR meni, narudžbe, konobarski panel, računi.",
  },
  KITCHEN_DISPLAY: {
    name: "Kuhinjski ekran",
    description: "Kanban prikaz jela za kuhinju.",
  },
  BAR_DISPLAY: { name: "Ekran za šank", description: "Kanban prikaz pića za šank." },
  RESERVATIONS: { name: "Rezervacije", description: "Online rezervacije stolova." },
  ADVANCED_ANALYTICS: {
    name: "Napredna analitika",
    description: "Detaljni izvještaji, poređenja i izvoz.",
  },
  MULTILINGUAL_MENU: { name: "Višejezični meni", description: "Meni na više jezika." },
  PROMOTIONS: { name: "Promocije", description: "Akcije, happy hour i popusti." },
  FLOOR_PLAN: { name: "Raspored sale", description: "Prilagođeni tlocrt lokala." },
  CUSTOMER_FEEDBACK: { name: "Povratne informacije", description: "Ocjene i komentari gostiju." },
};

const AUDIT_ACTION_LABEL: Record<string, string> = {
  "restaurant.create": "Objekat registrovan",
  "restaurant.update": "Podaci objekta izmijenjeni",
  "restaurant.active": "Objekat aktiviran",
  "restaurant.inactive": "Objekat deaktiviran",
  "module.enable": "Modul uključen",
  "module.disable": "Modul isključen",
  "subscription.update": "Pretplata izmijenjena",
  "settings.update": "Postavke objekta izmijenjene",
  "platform.settings_update": "Postavke platforme izmijenjene",
  "staff.create": "Zaposlenik dodan",
  "staff.update": "Zaposlenik izmijenjen",
  "staff.password_reset": "Lozinka zaposlenika promijenjena",
  "product.create": "Proizvod dodan",
  "product.price_change": "Cijena promijenjena",
  "product.archive": "Proizvod arhiviran",
  "product.restore": "Proizvod vraćen",
  "product.available": "Proizvod ponovo dostupan",
  "product.unavailable": "Proizvod označen nedostupnim",
  "category.archive": "Kategorija arhivirana",
  "table.create": "Sto dodan",
  "table.qr_rotated": "Novi QR kod stola",
  "table.pin_regenerated": "Novi PIN stola",
  "table.close_empty": "Prazan sto zatvoren",
  "order.reject": "Narudžba odbijena",
  "order.cancel": "Narudžba otkazana",
  "bill.paid": "Račun naplaćen",
  "shift.create": "Smjena dodana",
  "shift.update": "Smjena izmijenjena",
  "shift.delete": "Smjena obrisana",
  "shift.assign": "Rejon dodijeljen",
  "shift.assignment_update": "Rejon izmijenjen",
  "shift.unassign": "Rejon uklonjen",
};

export const auditActionLabel = (action: string) => AUDIT_ACTION_LABEL[action] ?? action;
