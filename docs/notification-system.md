# Notification System

## Overview

The app requires two types of scheduled notifications:

1. **Event Reminders** - 30 minutes before any calendar event starts
2. **Equipment Cleaning Reminders** - Twice daily at 12 PM and 11 PM (user's timezone) if equipment needs cleaning

## Implementation Approach

### Using Expo Notifications

Since this is an Expo app, use `expo-notifications` for local scheduled notifications.

### Event Reminders (30 minutes before)

When a user creates or updates an event:

```typescript
import * as Notifications from 'expo-notifications';

async function scheduleEventReminder(event: CalendarEvent) {
  const eventTime = new Date(event.start_time);
  const reminderTime = new Date(eventTime.getTime() - 30 * 60 * 1000); // 30 min before

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Upcoming Event',
      body: `${event.title} starts in 30 minutes`,
      data: { eventId: event.id, type: 'event_reminder' },
    },
    trigger: {
      date: reminderTime,
    },
  });
}
```

### Equipment Cleaning Reminders (12 PM and 11 PM)

Schedule daily repeating notifications:

```typescript
async function scheduleDailyCleaningReminders(userId: string) {
  // 12 PM reminder
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Equipment Check',
      body: 'Time to check if your equipment needs cleaning',
      data: { type: 'cleaning_reminder', time: 'noon' },
    },
    trigger: {
      hour: 12,
      minute: 0,
      repeats: true,
    },
  });

  // 11 PM reminder
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'End of Day Equipment Check',
      body: "Don't forget to clean your equipment!",
      data: { type: 'cleaning_reminder', time: 'evening' },
    },
    trigger: {
      hour: 23,
      minute: 0,
      repeats: true,
    },
  });
}
```

### Checking for Overdue Equipment

When the notification fires, check which equipment needs cleaning:

```typescript
async function getOverdueEquipment(userId: string) {
  const { data } = await supabase
    .from('equipment')
    .select('*')
    .eq('user_id', userId)
    .eq('notifications_enabled', true)
    .lt('next_cleaning_due', new Date().toISOString());

  return data || [];
}
```

## Setup Instructions

### 1. Request Notification Permissions

Add to `AuthContext` or main app initialization:

```typescript
import * as Notifications from 'expo-notifications';

async function registerForPushNotifications() {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    alert('Failed to get push notification permissions');
    return;
  }

  return true;
}
```

### 2. Configure Notification Handler

Add to root layout or app initialization:

```typescript
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});
```

### 3. Handle Notification Responses

Add listener for when user taps notification:

```typescript
useEffect(() => {
  const subscription = Notifications.addNotificationResponseReceivedListener(response => {
    const data = response.notification.request.content.data;

    if (data.type === 'event_reminder') {
      router.push('/calendar');
    } else if (data.type === 'cleaning_reminder') {
      router.push('/(tabs)/equipment');
    }
  });

  return () => subscription.remove();
}, []);
```

## Alternative: Supabase Edge Functions with Cron

For server-side scheduling (more reliable):

### 1. Create Event Reminder Edge Function

Deploy an edge function that runs every 30 minutes to check for upcoming events:

```typescript
// supabase/functions/event-reminders/index.ts
const now = new Date();
const thirtyMinutesFromNow = new Date(now.getTime() + 30 * 60 * 1000);

const { data: upcomingEvents } = await supabase
  .from('calendar_events')
  .select('*, user:user_id(id, username)')
  .gte('start_time', now.toISOString())
  .lte('start_time', thirtyMinutesFromNow.toISOString());

// Send push notifications via Expo Push API
for (const event of upcomingEvents) {
  await sendPushNotification(event.user.pushToken, {
    title: 'Upcoming Event',
    body: `${event.title} starts in 30 minutes`,
  });
}
```

### 2. Create Equipment Reminder Edge Function

Deploy an edge function that runs at 12 PM and 11 PM UTC (adjust for timezones):

```typescript
// supabase/functions/equipment-reminders/index.ts
const { data: overdueEquipment } = await supabase
  .from('equipment')
  .select('*, user:user_id(id, username, push_token)')
  .eq('notifications_enabled', true)
  .lt('next_cleaning_due', new Date().toISOString());

// Group by user and send one notification per user
const userEquipment = groupByUser(overdueEquipment);

for (const [userId, equipment] of Object.entries(userEquipment)) {
  await sendPushNotification(equipment[0].user.push_token, {
    title: 'Equipment Needs Cleaning',
    body: `You have ${equipment.length} items that need attention`,
  });
}
```

### 3. Schedule with Cron

Use a service like:
- Supabase Cron (if available)
- GitHub Actions
- External cron service (cron-job.org, EasyCron, etc.)

Example GitHub Actions workflow:

```yaml
name: Send Notifications
on:
  schedule:
    - cron: '0 12 * * *'  # 12 PM UTC
    - cron: '0 23 * * *'  # 11 PM UTC
    - cron: '*/30 * * * *' # Every 30 minutes for events

jobs:
  send-notifications:
    runs-on: ubuntu-latest
    steps:
      - name: Call Edge Function
        run: |
          curl -X POST https://your-project.supabase.co/functions/v1/equipment-reminders \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}"
```

## Recommended Implementation

For a production app, use a combination:

1. **Local notifications** for event reminders (scheduled when event is created)
2. **Server-side cron + edge functions** for equipment reminders (more reliable for daily schedules)
3. **Expo Push Notifications** for remote push delivery

This ensures notifications work even when the app is closed.
