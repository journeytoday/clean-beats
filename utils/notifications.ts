import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus === 'granted';
}

export async function scheduleEventReminder(eventId: string, eventTitle: string, eventDateTime: Date): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  const hasPermission = await requestNotificationPermissions();
  if (!hasPermission) {
    return null;
  }

  const reminderTime = new Date(eventDateTime.getTime() - 30 * 60 * 1000);
  const now = new Date();

  if (reminderTime <= now) {
    return null;
  }

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Upcoming Event',
        body: `${eventTitle} starts in 30 minutes`,
        data: {
          eventId,
          type: 'event_reminder',
          screen: '/calendar'
        },
        sound: true,
      },
      trigger: {
        date: reminderTime,
      },
    });

    return notificationId;
  } catch (error) {
    console.error('Error scheduling notification:', error);
    return null;
  }
}

export async function cancelNotification(notificationId: string): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    console.error('Error canceling notification:', error);
  }
}

export async function scheduleDailyCleaningReminders(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  const hasPermission = await requestNotificationPermissions();
  if (!hasPermission) {
    return;
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Equipment Check',
        body: 'Time to check if your equipment needs cleaning',
        data: {
          type: 'cleaning_reminder',
          time: 'noon',
          screen: '/(tabs)/equipment'
        },
        sound: true,
      },
      trigger: {
        hour: 12,
        minute: 0,
        repeats: true,
      },
    });

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'End of Day Equipment Check',
        body: "Don't forget to clean your equipment!",
        data: {
          type: 'cleaning_reminder',
          time: 'evening',
          screen: '/(tabs)/equipment'
        },
        sound: true,
      },
      trigger: {
        hour: 23,
        minute: 0,
        repeats: true,
      },
    });
  } catch (error) {
    console.error('Error scheduling daily reminders:', error);
  }
}

export function setupNotificationHandler(): void {
  if (Platform.OS === 'web') {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}
