import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Calendar as CalendarIcon,
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
  Wrench,
  LayoutGrid,
  Music,
  Disc3,
  Radio,
  Repeat,
  Mic2,
  MoreHorizontal,
  List,
  Grid3x3,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { ScheduleView } from '@/components/ScheduleView';
import { AnnualCalendarView } from '@/components/AnnualCalendarView';
import { useFocusEffect } from '@react-navigation/native';
import { scheduleEventReminder } from '@/utils/notifications';

interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  event_type: 'gig' | 'show' | 'jam' | 'rehearsal' | 'recording' | 'other';
  event_date: string;
  event_time?: string;
  location?: string;
  notes?: string;
  duration_minutes?: number;
}

interface Equipment {
  id: string;
  name: string;
  type: string;
  icon: string;
  last_cleaned_at: string | null;
  next_cleaning_due: string;
  cleaning_frequency_days: number;
}

interface CleaningEvent {
  id: string;
  equipment_id: string;
  equipment_name: string;
  equipment_icon: string;
  due_date: string;
  status: 'overdue' | 'due_today' | 'upcoming';
}

const EVENT_TYPES = ['gig', 'show', 'jam', 'rehearsal', 'recording', 'other'] as const;
const EVENT_ICONS: Record<string, any> = {
  gig: Music,
  show: Disc3,
  jam: Radio,
  rehearsal: Repeat,
  recording: Mic2,
  other: MoreHorizontal,
};

const EVENT_EMOJIS: Record<string, string> = {
  gig: '🎸',
  show: '🎪',
  jam: '🎵',
  rehearsal: '🎼',
  recording: '🎙️',
  other: '📅',
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_NAMES = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

type ViewMode = 'monthly' | 'schedule' | 'annual';

export default function CalendarScreen() {
  const { session } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('monthly');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [cleaningEvents, setCleaningEvents] = useState<CleaningEvent[]>([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showDayDetailModal, setShowDayDetailModal] = useState(false);
  const [showEventDetailModal, setShowEventDetailModal] = useState(false);
  const [showEditEventModal, setShowEditEventModal] = useState(false);
  const [showDeleteEventConfirm, setShowDeleteEventConfirm] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [filterCleaning, setFilterCleaning] = useState(true);
  const [filterEvents, setFilterEvents] = useState(true);
  const [filterEventTypes, setFilterEventTypes] = useState<Set<string>>(
    new Set(EVENT_TYPES)
  );

  const [newEvent, setNewEvent] = useState({
    title: '',
    event_type: 'gig' as CalendarEvent['event_type'],
    event_date: new Date().toISOString().split('T')[0],
    event_time: '',
    location: '',
    notes: '',
  });

  const [editEvent, setEditEvent] = useState({
    title: '',
    event_type: 'gig' as CalendarEvent['event_type'],
    event_date: '',
    event_time: '',
    location: '',
    notes: '',
  });

  useEffect(() => {
    if (session) {
      loadCalendarEvents();
      loadEquipment();
    }
  }, [session, currentDate]);

  useEffect(() => {
    generateCleaningEvents();
  }, [equipment]);

  useFocusEffect(
    useCallback(() => {
      if (session) {
        loadEquipment();
        loadCalendarEvents();
      }
    }, [session])
  );

  const loadCalendarEvents = async () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const startDate = new Date(year, month, 1);
    const endDate = new Date(year, month + 1, 0);

    const { data, error } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('user_id', session?.user.id)
      .gte('event_date', startDate.toISOString().split('T')[0])
      .lte('event_date', endDate.toISOString().split('T')[0])
      .order('event_date');

    if (!error && data) {
      setCalendarEvents(data);
    }
  };

  const loadEquipment = async () => {
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .eq('user_id', session?.user.id);

    if (!error && data) {
      setEquipment(data);
    }
  };

  const generateCleaningEvents = () => {
    const events: CleaningEvent[] = [];
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);

    equipment.forEach((item) => {
      if (!item.last_cleaned_at) return;

      const lastCleaned = new Date(item.last_cleaned_at);
      lastCleaned.setHours(0, 0, 0, 0);

      let currentCleaningDate = new Date(lastCleaned);

      while (currentCleaningDate <= monthEnd) {
        if (currentCleaningDate >= monthStart) {
          const dateStr = currentCleaningDate.toISOString().split('T')[0];
          events.push({
            id: `cleaning-${item.id}-${dateStr}`,
            equipment_id: item.id,
            equipment_name: item.name,
            equipment_icon: item.icon,
            equipment_type: item.type,
            due_date: dateStr,
            status: getCleaningStatus(dateStr),
          });
        }

        currentCleaningDate = new Date(currentCleaningDate);
        currentCleaningDate.setDate(currentCleaningDate.getDate() + item.cleaning_frequency_days);
      }
    });

    setCleaningEvents(events);
  };

  const getCleaningStatus = (dueDate: string): CleaningEvent['status'] => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);

    if (due < today) return 'overdue';
    if (due.getTime() === today.getTime()) return 'due_today';
    return 'upcoming';
  };

  const handleAddEvent = async () => {
    if (!newEvent.title || !newEvent.event_type) {
      Alert.alert('Error', 'Please fill in event title and type');
      return;
    }

    const { data, error } = await supabase.from('calendar_events').insert({
      user_id: session?.user.id,
      ...newEvent,
      event_time: newEvent.event_time || null,
      location: newEvent.location || null,
      notes: newEvent.notes || null,
    }).select().single();

    if (error) {
      console.error('Error adding event:', error);
      Alert.alert('Error', 'Failed to add event. Please try again.');
      return;
    }

    if (data && newEvent.event_time) {
      const eventDateTime = new Date(`${newEvent.event_date}T${newEvent.event_time}`);
      await scheduleEventReminder(data.id, newEvent.title, eventDateTime);
    }

    setShowAddModal(false);
    setNewEvent({
      title: '',
      event_type: 'gig',
      event_date: new Date().toISOString().split('T')[0],
      event_time: '',
      location: '',
      notes: '',
    });
    await loadCalendarEvents();
  };

  const handleEventPress = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setShowEventDetailModal(true);
  };

  const handleEditEvent = () => {
    if (!selectedEvent) return;

    setEditEvent({
      title: selectedEvent.title,
      event_type: selectedEvent.event_type,
      event_date: selectedEvent.event_date,
      event_time: selectedEvent.event_time || '',
      location: selectedEvent.location || '',
      notes: selectedEvent.notes || '',
    });
    setShowEventDetailModal(false);
    setShowEditEventModal(true);
  };

  const handleUpdateEvent = async () => {
    if (!selectedEvent || !editEvent.title || !editEvent.event_type) {
      Alert.alert('Error', 'Please fill in event title and type');
      return;
    }

    const { error } = await supabase
      .from('calendar_events')
      .update({
        title: editEvent.title,
        event_type: editEvent.event_type,
        event_date: editEvent.event_date,
        event_time: editEvent.event_time || null,
        location: editEvent.location || null,
        notes: editEvent.notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', selectedEvent.id);

    if (error) {
      console.error('Error updating event:', error);
      Alert.alert('Error', 'Failed to update event. Please try again.');
      return;
    }

    setShowEditEventModal(false);
    setSelectedEvent(null);
    await loadCalendarEvents();
  };

  const handleDeleteEvent = () => {
    setShowEventDetailModal(false);
    setShowDeleteEventConfirm(true);
  };

  const confirmDeleteEvent = async () => {
    if (!selectedEvent) return;

    const { error } = await supabase
      .from('calendar_events')
      .delete()
      .eq('id', selectedEvent.id);

    if (error) {
      console.error('Error deleting event:', error);
      Alert.alert('Error', 'Failed to delete event. Please try again.');
      return;
    }

    setShowDeleteEventConfirm(false);
    setSelectedEvent(null);
    await loadCalendarEvents();
  };

  const toggleEventType = (type: string) => {
    const newTypes = new Set(filterEventTypes);
    if (newTypes.has(type)) {
      newTypes.delete(type);
    } else {
      newTypes.add(type);
    }
    setFilterEventTypes(newTypes);
  };

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    return new Date(year, month, 1).getDay();
  };

  const getEventsForDate = (day: number) => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const dateStr = new Date(year, month, day).toISOString().split('T')[0];

    const events = [];

    if (filterEvents) {
      const dayEvents = calendarEvents.filter(
        (e) => e.event_date === dateStr && filterEventTypes.has(e.event_type)
      );
      events.push(...dayEvents);
    }

    if (filterCleaning) {
      const dayCleaning = cleaningEvents.filter(
        (e) => e.due_date.split('T')[0] === dateStr
      );
      events.push(...dayCleaning);
    }

    return events;
  };

  const getDateStatus = (day: number) => {
    const events = getEventsForDate(day);
    const hasOverdue = events.some(
      (e: any) => e.status === 'overdue'
    );
    const hasDueToday = events.some(
      (e: any) => e.status === 'due_today'
    );

    const today = new Date();
    const isToday =
      today.getDate() === day &&
      today.getMonth() === currentDate.getMonth() &&
      today.getFullYear() === currentDate.getFullYear();

    return { hasEvents: events.length > 0, hasOverdue, hasDueToday, isToday };
  };

  const calculateQuickStats = () => {
    const today = new Date();
    const thisMonth = today.getMonth();
    const thisYear = today.getFullYear();

    const eventsThisMonth = calendarEvents.length;

    const allCleaningThisMonth = equipment.filter((item) => {
      if (!item.next_cleaning_due) return false;
      const due = new Date(item.next_cleaning_due);
      return due.getMonth() === thisMonth && due.getFullYear() === thisYear;
    });

    const overdue = cleaningEvents.filter((e) => e.status === 'overdue');
    const dueToday = cleaningEvents.filter((e) => e.status === 'due_today');

    return {
      totalEquipment: equipment.length,
      eventsThisMonth,
      cleaningThisMonth: allCleaningThisMonth.length,
      cleaningToday: dueToday.length,
      overdue: overdue.length,
      dueToday: dueToday.length,
    };
  };

  const handleDayPress = (day: number) => {
    const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    setSelectedDate(date);
    setShowDayDetailModal(true);
  };

  const getSelectedDateEvents = () => {
    if (!selectedDate) return { events: [], cleanings: [] };

    const dateStr = selectedDate.toISOString().split('T')[0];

    const events = calendarEvents.filter((e) => {
      return e.event_date === dateStr;
    });

    const cleanings = cleaningEvents.filter((c) => {
      const dueDate = new Date(c.due_date);
      const dueStr = dueDate.toISOString().split('T')[0];
      return dueStr === dateStr;
    });

    return { events, cleanings };
  };

  const renderCalendarGrid = () => {
    const daysInMonth = getDaysInMonth(currentDate);
    const firstDay = getFirstDayOfMonth(currentDate);
    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(<View key={`empty-${i}`} style={styles.dayCell} />);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const { hasEvents, hasOverdue, hasDueToday, isToday } = getDateStatus(day);

      days.push(
        <TouchableOpacity
          key={day}
          style={[
            styles.dayCell,
            hasOverdue && styles.dayCellOverdue,
            hasDueToday && styles.dayCellDueToday,
            isToday && styles.dayCellToday,
          ]}
          onPress={() => handleDayPress(day)}
        >
          <Text style={styles.dayNumber}>{day}</Text>
          {hasEvents && <View style={styles.eventDot} />}
        </TouchableOpacity>
      );
    }

    return days;
  };

  const getUpcomingCleaning = () => {
    return cleaningEvents
      .filter((e) => e.status === 'overdue' || e.status === 'due_today')
      .sort((a, b) => {
        if (a.status === 'overdue' && b.status !== 'overdue') return -1;
        if (a.status !== 'overdue' && b.status === 'overdue') return 1;
        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      })
      .slice(0, 5);
  };

  const stats = calculateQuickStats();
  const upcomingCleaning = getUpcomingCleaning();

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));
  };

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTitle}>
          <CalendarIcon size={32} color="#60A5FA" strokeWidth={2} />
          <Text style={styles.title}>Calendar</Text>
        </View>

        <View style={styles.viewToggle}>
          <TouchableOpacity
            style={[styles.viewButton, viewMode === 'schedule' && styles.viewButtonActive]}
            onPress={() => setViewMode('schedule')}
          >
            <List size={20} color={viewMode === 'schedule' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
            <Text style={[styles.viewButtonText, viewMode === 'schedule' && styles.viewButtonTextActive]}>
              Schedule
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.viewButton, viewMode === 'monthly' && styles.viewButtonActive]}
            onPress={() => setViewMode('monthly')}
          >
            <CalendarIcon size={20} color={viewMode === 'monthly' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
            <Text style={[styles.viewButtonText, viewMode === 'monthly' && styles.viewButtonTextActive]}>
              Monthly
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.viewButton, viewMode === 'annual' && styles.viewButtonActive]}
            onPress={() => setViewMode('annual')}
          >
            <Grid3x3 size={20} color={viewMode === 'annual' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
            <Text style={[styles.viewButtonText, viewMode === 'annual' && styles.viewButtonTextActive]}>
              Annual
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {viewMode === 'schedule' && (
        <ScheduleView equipment={equipment} />
      )}

      {viewMode === 'annual' && (
        <AnnualCalendarView equipment={equipment} />
      )}

      {viewMode === 'monthly' && (
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>

        <TouchableOpacity style={styles.addButton} onPress={() => setShowAddModal(true)}>
          <Plus size={20} color="#FFFFFF" strokeWidth={2} />
          <Text style={styles.addButtonText}>Add Event</Text>
        </TouchableOpacity>

        <View style={styles.filterSection}>
          <Text style={styles.filterLabel}>Filter:</Text>
          <View style={styles.filterChips}>
            <TouchableOpacity
              style={[styles.filterChip, filterCleaning && styles.filterChipActive]}
              onPress={() => setFilterCleaning(!filterCleaning)}
            >
              <Wrench size={16} color={filterCleaning ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
              <Text style={[styles.filterChipText, filterCleaning && styles.filterChipTextActive]}>
                Cleaning Events
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, filterEvents && styles.filterChipActive]}
              onPress={() => setFilterEvents(!filterEvents)}
            >
              <LayoutGrid size={16} color={filterEvents ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
              <Text style={[styles.filterChipText, filterEvents && styles.filterChipTextActive]}>
                Events
              </Text>
            </TouchableOpacity>
          </View>

          {filterEvents && (
            <View style={styles.eventTypeFilters}>
              {EVENT_TYPES.map((type) => {
                const Icon = EVENT_ICONS[type];
                const isActive = filterEventTypes.has(type);
                return (
                  <TouchableOpacity
                    key={type}
                    style={[styles.eventTypeChip, isActive && styles.eventTypeChipActive]}
                    onPress={() => toggleEventType(type)}
                  >
                    <Text style={styles.eventTypeEmoji}>{EVENT_EMOJIS[type]}</Text>
                    <Text
                      style={[
                        styles.eventTypeText,
                        isActive && styles.eventTypeTextActive,
                      ]}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.calendarHeader}>
            <TouchableOpacity onPress={prevMonth} style={styles.navButton}>
              <ChevronLeft size={24} color="#FFFFFF" strokeWidth={2} />
            </TouchableOpacity>
            <Text style={styles.monthYear}>
              {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
            </Text>
            <TouchableOpacity onPress={nextMonth} style={styles.navButton}>
              <ChevronRight size={24} color="#FFFFFF" strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekDays}>
            {DAY_NAMES.map((day) => (
              <Text key={day} style={styles.weekDay}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>{renderCalendarGrid()}</View>
        </View>

        <View style={styles.sidebar}>
          <View style={styles.sidebarCard}>
            <Text style={styles.sidebarTitle}>This Month</Text>
            {upcomingCleaning.length > 0 && (
              <>
                <Text style={styles.sidebarSectionTitle}>Equipment Cleaning</Text>
                {upcomingCleaning.map((item) => (
                  <View key={item.id} style={styles.cleaningItem}>
                    <Text style={styles.cleaningIcon}>{item.equipment_icon}</Text>
                    <View style={styles.cleaningInfo}>
                      <Text style={styles.cleaningName}>{item.equipment_name}</Text>
                      <Text style={styles.cleaningDate}>
                        {new Date(item.due_date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    </View>
                    {item.status === 'overdue' && (
                      <View style={styles.overdueBadge}>
                        <Text style={styles.overdueBadgeText}>Overdue</Text>
                      </View>
                    )}
                  </View>
                ))}
                {cleaningEvents.length > 5 && (
                  <Text style={styles.moreText}>
                    +{cleaningEvents.length - 5} more cleaning tasks
                  </Text>
                )}
              </>
            )}
          </View>

          <View style={styles.statsCard}>
            <Text style={styles.statsTitle}>Quick Stats</Text>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Total Equipment</Text>
              <Text style={styles.statValue}>{stats.totalEquipment}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Events This Month</Text>
              <Text style={styles.statValue}>{stats.eventsThisMonth}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Cleaning This Month</Text>
              <Text style={styles.statValue}>{stats.cleaningThisMonth}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Cleaning Today</Text>
              <Text style={styles.statValue}>{stats.cleaningToday}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, styles.statLabelDanger]}>Overdue</Text>
              <Text style={[styles.statValue, styles.statValueDanger]}>{stats.overdue}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, styles.statLabelWarning]}>Due Today</Text>
              <Text style={[styles.statValue, styles.statValueWarning]}>{stats.dueToday}</Text>
            </View>
          </View>
        </View>
        </ScrollView>
      )}

      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Event</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Event Title</Text>
              <TextInput
                style={styles.input}
                value={newEvent.title}
                onChangeText={(text) => setNewEvent({ ...newEvent, title: text })}
                placeholder="Enter event title"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Event Type</Text>
              <View style={styles.eventTypeGrid}>
                {EVENT_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.eventTypeOption,
                      newEvent.event_type === type && styles.eventTypeOptionActive,
                    ]}
                    onPress={() => setNewEvent({ ...newEvent, event_type: type })}
                  >
                    <Text style={styles.eventTypeOptionEmoji}>{EVENT_EMOJIS[type]}</Text>
                    <Text
                      style={[
                        styles.eventTypeOptionText,
                        newEvent.event_type === type && styles.eventTypeOptionTextActive,
                      ]}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Date</Text>
              <TextInput
                style={styles.input}
                value={newEvent.event_date}
                onChangeText={(text) => setNewEvent({ ...newEvent, event_date: text })}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Time (Optional)</Text>
              <TextInput
                style={styles.input}
                value={newEvent.event_time}
                onChangeText={(text) => setNewEvent({ ...newEvent, event_time: text })}
                placeholder="HH:MM"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Location (Optional)</Text>
              <TextInput
                style={styles.input}
                value={newEvent.location}
                onChangeText={(text) => setNewEvent({ ...newEvent, location: text })}
                placeholder="Enter location"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={newEvent.notes}
                onChangeText={(text) => setNewEvent({ ...newEvent, notes: text })}
                placeholder="Additional notes..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity style={styles.saveButton} onPress={handleAddEvent}>
                <Text style={styles.saveButtonText}>Add Event</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDayDetailModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDayDetailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedDate &&
                  selectedDate.toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
              </Text>
              <TouchableOpacity onPress={() => setShowDayDetailModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {(() => {
                const { events, cleanings } = getSelectedDateEvents();
                const hasItems = events.length > 0 || cleanings.length > 0;

                if (!hasItems) {
                  return (
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyStateText}>No events or cleanings scheduled</Text>
                    </View>
                  );
                }

                return (
                  <>
                    {cleanings.length > 0 && (
                      <>
                        <Text style={styles.sectionTitle}>Equipment Cleaning</Text>
                        {cleanings.map((cleaning) => (
                          <View key={cleaning.id} style={styles.dayDetailItem}>
                            <Text style={styles.dayDetailIcon}>{cleaning.equipment_icon}</Text>
                            <View style={styles.dayDetailInfo}>
                              <Text style={styles.dayDetailName}>{cleaning.equipment_name}</Text>
                              <Text style={styles.dayDetailType}>
                                {cleaning.equipment_type.charAt(0).toUpperCase() +
                                  cleaning.equipment_type.slice(1)}
                              </Text>
                              {cleaning.status === 'overdue' && (
                                <View style={styles.statusBadge}>
                                  <Text style={styles.statusBadgeText}>Overdue</Text>
                                </View>
                              )}
                              {cleaning.status === 'due_today' && (
                                <View style={[styles.statusBadge, { backgroundColor: '#F59E0B' }]}>
                                  <Text style={styles.statusBadgeText}>Due Today</Text>
                                </View>
                              )}
                            </View>
                          </View>
                        ))}
                      </>
                    )}

                    {events.length > 0 && (
                      <>
                        <Text style={styles.sectionTitle}>Events</Text>
                        {events.map((event) => (
                          <TouchableOpacity
                            key={event.id}
                            style={styles.dayDetailItem}
                            onPress={() => {
                              setShowDayDetailModal(false);
                              handleEventPress(event);
                            }}
                          >
                            <Text style={styles.dayDetailIcon}>{EVENT_EMOJIS[event.event_type]}</Text>
                            <View style={styles.dayDetailInfo}>
                              <Text style={styles.dayDetailName}>{event.title}</Text>
                              <Text style={styles.dayDetailType}>
                                {event.event_type.charAt(0).toUpperCase() + event.event_type.slice(1)}
                              </Text>
                              {event.event_time && (
                                <Text style={styles.dayDetailTime}>
                                  {new Date(`2000-01-01T${event.event_time}`).toLocaleTimeString(
                                    'en-US',
                                    {
                                      hour: 'numeric',
                                      minute: '2-digit',
                                      hour12: true,
                                    }
                                  )}
                                </Text>
                              )}
                              {event.location && (
                                <Text style={styles.dayDetailLocation}>{event.location}</Text>
                              )}
                              {event.notes && (
                                <Text style={styles.dayDetailNotes}>{event.notes}</Text>
                              )}
                            </View>
                          </TouchableOpacity>
                        ))}
                      </>
                    )}
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showEventDetailModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowEventDetailModal(false);
          setSelectedEvent(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selectedEvent && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedEvent.title}</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setShowEventDetailModal(false);
                      setSelectedEvent(null);
                    }}
                  >
                    <X size={24} color="#9CA3AF" strokeWidth={2} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                  <View style={styles.eventDetailContainer}>
                    <Text style={styles.eventDetailEmoji}>{EVENT_EMOJIS[selectedEvent.event_type]}</Text>
                    <Text style={styles.eventDetailType}>
                      {selectedEvent.event_type.charAt(0).toUpperCase() + selectedEvent.event_type.slice(1)}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Date</Text>
                    <Text style={styles.detailValue}>
                      {new Date(selectedEvent.event_date + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </Text>
                  </View>

                  {selectedEvent.event_time && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Time</Text>
                      <Text style={styles.detailValue}>
                        {new Date(`2000-01-01T${selectedEvent.event_time}`).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </Text>
                    </View>
                  )}

                  {selectedEvent.location && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Location</Text>
                      <Text style={styles.detailValue}>{selectedEvent.location}</Text>
                    </View>
                  )}

                  {selectedEvent.notes && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Notes</Text>
                      <Text style={styles.detailValue}>{selectedEvent.notes}</Text>
                    </View>
                  )}

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={[styles.detailActionButton, styles.editButton]}
                      onPress={handleEditEvent}
                    >
                      <Text style={styles.detailActionText}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.detailActionButton, styles.deleteButton]}
                      onPress={handleDeleteEvent}
                    >
                      <Text style={styles.deleteButtonText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={showEditEventModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowEditEventModal(false);
          setSelectedEvent(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Event</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowEditEventModal(false);
                  setSelectedEvent(null);
                }}
              >
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Event Title</Text>
              <TextInput
                style={styles.input}
                value={editEvent.title}
                onChangeText={(text) => setEditEvent({ ...editEvent, title: text })}
                placeholder="Enter event title"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Event Type</Text>
              <View style={styles.eventTypeGrid}>
                {EVENT_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.eventTypeOption,
                      editEvent.event_type === type && styles.eventTypeOptionActive,
                    ]}
                    onPress={() => setEditEvent({ ...editEvent, event_type: type })}
                  >
                    <Text style={styles.eventTypeOptionEmoji}>{EVENT_EMOJIS[type]}</Text>
                    <Text
                      style={[
                        styles.eventTypeOptionText,
                        editEvent.event_type === type && styles.eventTypeOptionTextActive,
                      ]}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Date</Text>
              <TextInput
                style={styles.input}
                value={editEvent.event_date}
                onChangeText={(text) => setEditEvent({ ...editEvent, event_date: text })}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Time (Optional)</Text>
              <TextInput
                style={styles.input}
                value={editEvent.event_time}
                onChangeText={(text) => setEditEvent({ ...editEvent, event_time: text })}
                placeholder="HH:MM"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Location (Optional)</Text>
              <TextInput
                style={styles.input}
                value={editEvent.location}
                onChangeText={(text) => setEditEvent({ ...editEvent, location: text })}
                placeholder="Enter location"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={editEvent.notes}
                onChangeText={(text) => setEditEvent({ ...editEvent, notes: text })}
                placeholder="Additional notes..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity style={styles.saveButton} onPress={handleUpdateEvent}>
                <Text style={styles.saveButtonText}>Update Event</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDeleteEventConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowDeleteEventConfirm(false);
          setSelectedEvent(null);
        }}
      >
        <View style={styles.deleteModalOverlay}>
          <View style={styles.deleteModalContent}>
            <View style={styles.deleteModalHeader}>
              <CalendarIcon size={24} color="#EF4444" strokeWidth={2} />
              <Text style={styles.deleteModalTitle}>Delete Event</Text>
            </View>
            <Text style={styles.deleteModalMessage}>
              Are you sure you want to delete "{selectedEvent?.title}"? This action cannot be undone.
            </Text>
            <View style={styles.deleteModalActions}>
              <TouchableOpacity
                style={[styles.deleteModalButton, styles.deleteModalCancelButton]}
                onPress={() => {
                  setShowDeleteEventConfirm(false);
                  setSelectedEvent(null);
                }}
              >
                <Text style={styles.deleteModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteModalButton, styles.deleteModalConfirmButton]}
                onPress={confirmDeleteEvent}
              >
                <Text style={styles.deleteModalConfirmText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  viewButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  viewButtonActive: {
    backgroundColor: '#7C3AED',
  },
  viewButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  viewButtonTextActive: {
    color: '#FFFFFF',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  addButton: {
    backgroundColor: '#7C3AED',
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  filterSection: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  filterLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D1D5DB',
    marginBottom: 8,
  },
  filterChips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1F2937',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  filterChipActive: {
    backgroundColor: '#7C3AED',
  },
  filterChipText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  eventTypeFilters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  eventTypeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1F2937',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  eventTypeChipActive: {
    backgroundColor: '#7C3AED',
  },
  eventTypeEmoji: {
    fontSize: 14,
  },
  eventTypeText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  eventTypeTextActive: {
    color: '#FFFFFF',
  },
  calendarCard: {
    backgroundColor: '#1F2937',
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  navButton: {
    padding: 4,
  },
  monthYear: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  weekDays: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
    margin: 2,
    borderRadius: 8,
    position: 'relative',
  },
  dayCellOverdue: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  dayCellDueToday: {
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  dayCellToday: {
    borderWidth: 3,
    borderColor: '#F59E0B',
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  eventDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#7C3AED',
    position: 'absolute',
    bottom: 4,
  },
  sidebar: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  sidebarCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sidebarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  sidebarSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
    marginBottom: 12,
  },
  cleaningItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  cleaningIcon: {
    fontSize: 24,
  },
  cleaningInfo: {
    flex: 1,
  },
  cleaningName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  cleaningDate: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  overdueBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  overdueBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  moreText: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 8,
  },
  statsCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#D1D5DB',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statLabelDanger: {
    color: '#EF4444',
  },
  statValueDanger: {
    color: '#EF4444',
  },
  statLabelWarning: {
    color: '#F59E0B',
  },
  statValueWarning: {
    color: '#F59E0B',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D1D5DB',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#111827',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#374151',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  eventTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  eventTypeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#111827',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#374151',
  },
  eventTypeOptionActive: {
    borderColor: '#7C3AED',
    backgroundColor: '#7C3AED20',
  },
  eventTypeOptionEmoji: {
    fontSize: 18,
  },
  eventTypeOptionText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  eventTypeOptionTextActive: {
    color: '#FFFFFF',
  },
  saveButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    color: '#6B7280',
    fontStyle: 'italic',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 16,
    marginBottom: 12,
  },
  dayDetailItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#111827',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  dayDetailIcon: {
    fontSize: 32,
  },
  dayDetailInfo: {
    flex: 1,
  },
  dayDetailName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  dayDetailType: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 4,
    textTransform: 'capitalize',
  },
  dayDetailTime: {
    fontSize: 13,
    color: '#60A5FA',
    marginBottom: 4,
  },
  dayDetailLocation: {
    fontSize: 13,
    color: '#10B981',
    marginBottom: 4,
  },
  dayDetailNotes: {
    fontSize: 13,
    color: '#D1D5DB',
    marginTop: 8,
    lineHeight: 18,
  },
  statusBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  eventDetailContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  eventDetailEmoji: {
    fontSize: 48,
    marginBottom: 8,
  },
  eventDetailType: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  detailRow: {
    marginBottom: 20,
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
    marginBottom: 6,
  },
  detailValue: {
    fontSize: 16,
    color: '#FFFFFF',
    lineHeight: 22,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  detailActionButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailActionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  editButton: {
    backgroundColor: '#374151',
  },
  deleteButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  deleteButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '600',
  },
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteModalContent: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 24,
    marginHorizontal: 20,
    maxWidth: 400,
    width: '100%',
  },
  deleteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  deleteModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  deleteModalMessage: {
    fontSize: 15,
    color: '#D1D5DB',
    lineHeight: 22,
    marginBottom: 24,
  },
  deleteModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  deleteModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteModalCancelButton: {
    backgroundColor: '#374151',
  },
  deleteModalCancelText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  deleteModalConfirmButton: {
    backgroundColor: '#EF4444',
  },
  deleteModalConfirmText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
