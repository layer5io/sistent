import useNotificationHandler, { type NotificationHandlerOptions } from './notification-handler';
import { notificationStore, useNotificationStore } from './notification-store';

export type { NotificationRecord, NotificationVariant } from './notification-store';
export {
  notificationStore,
  useNotificationHandler,
  useNotificationStore,
  type NotificationHandlerOptions
};