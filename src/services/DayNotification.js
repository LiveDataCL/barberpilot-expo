import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID  = 'day-summary';
const NOTIF_ID    = 'day-summary';

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name:         'Resumen del día',
    importance:   Notifications.AndroidImportance.LOW,
    enableLights: false,
    showBadge:    false,
  });
}

let ultimo = null;   // the last figures shown: a refresh with the same ones does not notify again

export async function updateDayNotification(barbero, n, factura, cobra) {
  const cifras = barbero.bid + '|' + n + '|' + Math.round(cobra) + '|' + new Date().toDateString();
  if (cifras === ultimo) return;
  ultimo = cifras;
  try {
    await ensureChannel();
    await Notifications.cancelScheduledNotificationAsync(NOTIF_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_ID,
      content: {
        title: 'BarberPilot · ' + barbero.nombre,
        body:  '✂️ ' + n + ' servicios · 💰 $' + Math.round(cobra).toLocaleString('es-CL'),
        ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
      },
      trigger: null,
    });
  } catch (_) {}
}
