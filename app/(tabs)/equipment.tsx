import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, Switch, Alert, Image, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Music, Plus, X, ChevronDown, Flame, Calendar as CalendarIcon, Download, Upload, ImageIcon, Clock, Trash2, Edit3 } from 'lucide-react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import * as ImagePicker from 'expo-image-picker';
import { canCleanEquipment, formatTimeRemaining, getCountdownParts } from '@/utils/cleaningRestrictions';

type Equipment = {
  id: string;
  name: string;
  type: string;
  icon: string;
  description?: string;
  photo_url?: string;
  cleaning_frequency_days: number;
  notifications_enabled: boolean;
  show_on_profile: boolean;
  current_streak: number;
  best_streak: number;
  last_cleaned_at?: string;
  next_cleaning_due?: string;
};

type CleaningSupply = {
  id: string;
  name: string;
  type: string;
  quantity: number;
  description?: string;
  photo_url?: string;
  cost_per_unit?: number;
  supplier?: string;
  replacement_frequency_days?: number;
  purchase_date?: string;
  next_replacement_due?: string;
  notes?: string;
  show_on_profile: boolean;
};

type CleaningLog = {
  id: string;
  equipment_id: string;
  equipment_name: string;
  equipment_type: string;
  cleaned_at: string;
  notes?: string;
  streak_before: number;
  streak_after: number;
};

const EQUIPMENT_TYPES = ['guitar', 'drums', 'microphone', 'speaker', 'keyboard', 'violin', 'trumpet', 'saxophone', 'amplifier', 'mixer', 'headphones', 'other'];
const EQUIPMENT_ICONS: { [key: string]: string } = {
  guitar: '🎸',
  drums: '🥁',
  microphone: '🎤',
  speaker: '🔊',
  keyboard: '🎹',
  violin: '🎻',
  trumpet: '🎺',
  saxophone: '🎷',
  amplifier: '📢',
  mixer: '🎚️',
  headphones: '🎧',
  other: '🎵'
};

const SUPPLY_TYPES = ['cloth', 'brush', 'spray', 'polish', 'oil', 'other'];

export default function EquipmentScreen() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<'musical' | 'cleaning' | 'schedule' | 'history'>('musical');
  const [showAddEquipmentModal, setShowAddEquipmentModal] = useState(false);
  const [showAddSupplyModal, setShowAddSupplyModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [supplies, setSupplies] = useState<CleaningSupply[]>([]);
  const [cleaningLogs, setCleaningLogs] = useState<CleaningLog[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'next_cleaning' | 'last_cleaned'>('name');

  const [newEquipment, setNewEquipment] = useState({
    name: '',
    type: '',
    icon: '🎵',
    description: '',
    photo_url: '',
    cleaning_frequency_days: 30,
    notifications_enabled: false,
    show_on_profile: false
  });

  const [newSupply, setNewSupply] = useState({
    name: '',
    type: '',
    quantity: 1,
    description: '',
    photo_url: '',
    cost_per_unit: '',
    supplier: '',
    replacement_frequency_days: 90,
    notes: '',
    show_on_profile: false
  });

  const [editEquipment, setEditEquipment] = useState({
    name: '',
    type: '',
    icon: '🎵',
    description: '',
    photo_url: '',
    cleaning_frequency_days: 30,
    notifications_enabled: false,
    show_on_profile: false
  });

  const [cleaningStatuses, setCleaningStatuses] = useState<Record<string, any>>({});
  const [countdownTick, setCountdownTick] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [equipmentToDelete, setEquipmentToDelete] = useState<Equipment | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showEditSupplyModal, setShowEditSupplyModal] = useState(false);
  const [editSupply, setEditSupply] = useState({
    id: '',
    name: '',
    type: '',
    quantity: 1,
    description: '',
    photo_url: '',
    cost_per_unit: '',
    supplier: '',
    replacement_frequency_days: 90,
    notes: '',
    show_on_profile: false
  });
  const [showDeleteSupplyConfirm, setShowDeleteSupplyConfirm] = useState(false);
  const [supplyToDelete, setSupplyToDelete] = useState<CleaningSupply | null>(null);

  useEffect(() => {
    if (session) {
      loadEquipment();
      loadSupplies();
      loadCleaningLogs();
    }
  }, [session]);

  useEffect(() => {
    updateCleaningStatuses();
  }, [equipment, countdownTick]);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setCountdownTick(prev => prev + 1);
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const updateCleaningStatuses = useCallback(() => {
    const statuses: Record<string, any> = {};
    equipment.forEach(item => {
      statuses[item.id] = canCleanEquipment(
        item.last_cleaned_at || null,
        item.cleaning_frequency_days
      );
    });
    setCleaningStatuses(statuses);
  }, [equipment]);

  const loadEquipment = async () => {
    setRefreshing(true);
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .eq('user_id', session?.user.id)
      .order('name');

    if (!error && data) {
      setEquipment(data);
    }
    setRefreshing(false);
  };

  const loadSupplies = async () => {
    const { data, error } = await supabase
      .from('cleaning_supplies')
      .select('*')
      .eq('user_id', session?.user.id)
      .order('name');

    if (!error && data) {
      setSupplies(data);
    }
  };

  const loadCleaningLogs = async () => {
    const { data, error } = await supabase
      .from('cleaning_logs')
      .select(`
        id,
        equipment_id,
        cleaned_at,
        notes,
        streak_before,
        streak_after,
        equipment:equipment_id (name, type)
      `)
      .eq('user_id', session?.user.id)
      .order('cleaned_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      const logs = data.map(log => ({
        id: log.id,
        equipment_id: log.equipment_id,
        equipment_name: (log.equipment as any)?.name || 'Unknown',
        equipment_type: (log.equipment as any)?.type || 'other',
        cleaned_at: log.cleaned_at,
        notes: log.notes,
        streak_before: log.streak_before,
        streak_after: log.streak_after
      }));
      setCleaningLogs(logs);
    }
  };

  const handleAddEquipment = async () => {
    if (!newEquipment.name || !newEquipment.type) {
      Alert.alert('Error', 'Please fill in equipment name and type');
      return;
    }

    const { error } = await supabase.from('equipment').insert({
      user_id: session?.user.id,
      ...newEquipment,
      last_cleaned_at: null,
      next_cleaning_due: null
    });

    if (!error) {
      setShowAddEquipmentModal(false);
      setNewEquipment({
        name: '',
        type: '',
        icon: '🎵',
        description: '',
        photo_url: '',
        cleaning_frequency_days: 30,
        notifications_enabled: false,
        show_on_profile: false
      });
      await loadEquipment();
    }
  };

  const handleAddSupply = async () => {
    if (!newSupply.name || !newSupply.type) {
      Alert.alert('Error', 'Please fill in supply name and type');
      return;
    }

    const { error } = await supabase.from('cleaning_supplies').insert({
      user_id: session?.user.id,
      ...newSupply,
      cost_per_unit: newSupply.cost_per_unit ? parseFloat(newSupply.cost_per_unit) : null
    });

    if (!error) {
      setShowAddSupplyModal(false);
      setNewSupply({
        name: '',
        type: '',
        quantity: 1,
        description: '',
        photo_url: '',
        cost_per_unit: '',
        supplier: '',
        replacement_frequency_days: 90,
        notes: '',
        show_on_profile: false
      });
      loadSupplies();
    }
  };

  const handleLogCleaning = async (equipmentId: string) => {
    const status = cleaningStatuses[equipmentId];

    if (!status || !status.canClean) {
      Alert.alert(
        'Cannot Clean Yet',
        `This equipment was cleaned recently. You can clean it again in ${status?.message || 'some time'}.`,
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      const { data, error } = await supabase.rpc('validate_and_log_cleaning', {
        p_equipment_id: equipmentId,
        p_user_id: session?.user.id,
        p_notes: null
      });

      if (error) {
        console.error('Error logging cleaning:', error);
        Alert.alert('Error', 'Failed to log cleaning. Please try again.');
        return;
      }

      if (data && data.length > 0) {
        const result = data[0];

        if (result.success) {
          Alert.alert(
            'Success!',
            `Cleaning logged successfully! Current streak: ${result.new_streak}`,
            [{ text: 'Great!' }]
          );

          loadEquipment();
          loadCleaningLogs();
        } else {
          Alert.alert(
            'Cannot Clean Yet',
            result.message,
            [{ text: 'OK' }]
          );
        }
      }
    } catch (err) {
      console.error('Exception logging cleaning:', err);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    }
  };

  const exportToCSV = () => {
    Alert.alert('Export', 'CSV export functionality will be implemented');
  };

  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library to upload images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setNewEquipment({...newEquipment, photo_url: result.assets[0].uri});
    }
  };

  const pickSupplyImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library to upload images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setNewSupply({...newSupply, photo_url: result.assets[0].uri});
    }
  };

  const pickEditImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library to upload images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setEditEquipment({...editEquipment, photo_url: result.assets[0].uri});
    }
  };

  const handleViewEquipment = (item: Equipment) => {
    console.log('handleViewEquipment called for:', item.name);
    setSelectedEquipment(item);
    setShowDetailModal(true);
  };

  const handleEditEquipment = (equipment?: Equipment) => {
    const equipToEdit = equipment || selectedEquipment;
    if (equipToEdit) {
      setSelectedEquipment(equipToEdit);
      setEditEquipment({
        name: equipToEdit.name,
        type: equipToEdit.type,
        icon: equipToEdit.icon,
        description: equipToEdit.description || '',
        photo_url: equipToEdit.photo_url || '',
        cleaning_frequency_days: equipToEdit.cleaning_frequency_days,
        notifications_enabled: equipToEdit.notifications_enabled,
        show_on_profile: equipToEdit.show_on_profile
      });
      setShowDetailModal(false);
      setShowEditModal(true);
    }
  };

  const handleUpdateEquipment = async () => {
    if (!selectedEquipment) return;

    if (!editEquipment.name || !editEquipment.type) {
      Alert.alert('Error', 'Please fill in equipment name and type');
      return;
    }

    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + editEquipment.cleaning_frequency_days);

    const { error } = await supabase
      .from('equipment')
      .update({
        ...editEquipment,
        next_cleaning_due: nextDue.toISOString()
      })
      .eq('id', selectedEquipment.id);

    if (!error) {
      setShowEditModal(false);
      setSelectedEquipment(null);
      await loadEquipment();
    }
  };

  const handleDeleteEquipment = async (equipment?: Equipment) => {
    const equipToDelete = equipment || selectedEquipment;

    if (!equipToDelete) {
      console.error('No equipment selected for deletion');
      return;
    }

    console.log('handleDeleteEquipment called for:', equipToDelete.name);
    setEquipmentToDelete(equipToDelete);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!equipmentToDelete) return;

    try {
      console.log('Attempting to delete equipment:', equipmentToDelete.id);

      const { data, error } = await supabase
        .from('equipment')
        .delete()
        .eq('id', equipmentToDelete.id)
        .eq('user_id', session?.user.id);

      if (error) {
        console.error('Delete error:', error);
        Alert.alert(
          'Delete Failed',
          `Could not delete equipment: ${error.message}`,
          [{ text: 'OK' }]
        );
        return;
      }

      console.log('Delete successful');

      setShowDeleteConfirm(false);
      setEquipmentToDelete(null);
      setShowDetailModal(false);
      setShowEditModal(false);
      setSelectedEquipment(null);
      await loadEquipment();
      await loadCleaningLogs();
    } catch (err) {
      console.error('Exception during delete:', err);
      Alert.alert(
        'Error',
        'An unexpected error occurred while deleting',
        [{ text: 'OK' }]
      );
    }
  };

  const handleEditSupply = (supply: CleaningSupply) => {
    setEditSupply({
      id: supply.id,
      name: supply.name,
      type: supply.type,
      quantity: supply.quantity,
      description: supply.description || '',
      photo_url: supply.photo_url || '',
      cost_per_unit: supply.cost_per_unit?.toString() || '',
      supplier: supply.supplier || '',
      replacement_frequency_days: supply.replacement_frequency_days || 90,
      notes: supply.notes || '',
      show_on_profile: supply.show_on_profile
    });
    setShowEditSupplyModal(true);
  };

  const handleUpdateSupply = async () => {
    if (!editSupply.name || !editSupply.type) {
      Alert.alert('Error', 'Please fill in supply name and type');
      return;
    }

    const { error } = await supabase
      .from('cleaning_supplies')
      .update({
        name: editSupply.name,
        type: editSupply.type,
        quantity: editSupply.quantity,
        description: editSupply.description || null,
        photo_url: editSupply.photo_url || null,
        cost_per_unit: editSupply.cost_per_unit ? parseFloat(editSupply.cost_per_unit) : null,
        supplier: editSupply.supplier || null,
        replacement_frequency_days: editSupply.replacement_frequency_days,
        notes: editSupply.notes || null,
        show_on_profile: editSupply.show_on_profile
      })
      .eq('id', editSupply.id);

    if (!error) {
      setShowEditSupplyModal(false);
      loadSupplies();
    } else {
      Alert.alert('Error', 'Failed to update supply');
    }
  };

  const handleDeleteSupply = (supply: CleaningSupply) => {
    setSupplyToDelete(supply);
    setShowDeleteSupplyConfirm(true);
  };

  const confirmDeleteSupply = async () => {
    if (!supplyToDelete) return;

    const { error } = await supabase
      .from('cleaning_supplies')
      .delete()
      .eq('id', supplyToDelete.id);

    if (!error) {
      setShowDeleteSupplyConfirm(false);
      setSupplyToDelete(null);
      loadSupplies();
    } else {
      Alert.alert('Error', 'Failed to delete supply');
    }
  };

  const handleResetCleaningHistory = async () => {
    if (!selectedEquipment) return;

    Alert.alert(
      'Reset Cleaning History',
      'This will clear all cleaning history and unlock this equipment. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('equipment')
              .update({
                last_cleaned_at: null,
                next_cleaning_due: null,
                current_streak: 0,
                best_streak: 0,
                updated_at: new Date().toISOString()
              })
              .eq('id', selectedEquipment.id);

            if (!error) {
              await loadEquipment();
              await loadCleaningLogs();
              setShowDetailModal(false);
              Alert.alert('Success', 'Cleaning history has been reset');
            } else {
              Alert.alert('Error', 'Failed to reset cleaning history');
            }
          }
        }
      ]
    );
  };

  const getDaysUntilDue = (dueDate?: string) => {
    if (!dueDate) return null;
    const due = new Date(dueDate);
    const now = new Date();
    const diff = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  const getStatusColor = (days?: number | null) => {
    if (days === null || days === undefined) return '#9BA3AF';
    if (days < 0) return '#EF4444';
    if (days <= 3) return '#F59E0B';
    return '#10B981';
  };

  const filteredEquipment = equipment
    .filter(e => filterType === 'all' || e.type === filterType)
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'next_cleaning') {
        return (a.next_cleaning_due || '').localeCompare(b.next_cleaning_due || '');
      }
      return (b.last_cleaned_at || '').localeCompare(a.last_cleaned_at || '');
    });

  const upcomingCleanings = equipment
    .filter(e => e.next_cleaning_due)
    .sort((a, b) => (a.next_cleaning_due || '').localeCompare(b.next_cleaning_due || ''))
    .slice(0, 5);

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTitle}>
          <Music size={36} color="#60A5FA" strokeWidth={2} />
          <View style={styles.headerTextContainer}>
            <Text style={styles.title}>Equipment Management</Text>
          </View>
        </View>
      </View>

      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'musical' && styles.tabActive]}
          onPress={() => setActiveTab('musical')}
        >
          <Text style={[styles.tabText, activeTab === 'musical' && styles.tabTextActive]}>Musical</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'cleaning' && styles.tabActive]}
          onPress={() => setActiveTab('cleaning')}
        >
          <Text style={[styles.tabText, activeTab === 'cleaning' && styles.tabTextActive]}>Cleaning</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'schedule' && styles.tabActive]}
          onPress={() => setActiveTab('schedule')}
        >
          <Text style={[styles.tabText, activeTab === 'schedule' && styles.tabTextActive]}>Schedule</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.tabActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>History</Text>
        </TouchableOpacity>
        {(activeTab === 'musical' || activeTab === 'cleaning') && (
          <TouchableOpacity
            style={styles.tabAddButton}
            onPress={() => activeTab === 'musical' ? setShowAddEquipmentModal(true) : setShowAddSupplyModal(true)}
          >
            <Plus size={20} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>

      {activeTab === 'musical' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.filtersContainer}>
            <View style={styles.filterDropdown}>
              <Text style={styles.dropdownText}>All Types</Text>
              <ChevronDown size={16} color="#9BA3AF" strokeWidth={2} />
            </View>
            <View style={styles.filterDropdown}>
              <Text style={styles.dropdownText}>Name</Text>
              <ChevronDown size={16} color="#9BA3AF" strokeWidth={2} />
            </View>
          </View>

          {filteredEquipment.length === 0 ? (
            <View style={styles.emptyState}>
              <Music size={60} color="#374151" strokeWidth={1.5} />
              <Text style={styles.emptyTitle}>No equipment added yet</Text>
              <Text style={styles.emptySubtitle}>Start by adding your first{'\n'}piece of equipment</Text>
              <TouchableOpacity style={styles.emptyButton} onPress={() => setShowAddEquipmentModal(true)}>
                <Plus size={18} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.emptyButtonText}>Add Equipment</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.equipmentGrid}>
              {filteredEquipment.map(item => {
                const daysUntil = getDaysUntilDue(item.next_cleaning_due);
                const cleanStatus = cleaningStatuses[item.id];
                const countdown = cleanStatus?.timeRemaining > 0 ? getCountdownParts(cleanStatus.timeRemaining) : null;

                return (
                  <View key={item.id} style={styles.equipmentCard}>
                    <TouchableOpacity
                      style={styles.equipmentCardContent}
                      onPress={() => {
                        console.log('Card pressed:', item.name);
                        handleViewEquipment(item);
                      }}
                      activeOpacity={0.7}
                    >
                      {item.photo_url ? (
                        <Image source={{ uri: item.photo_url }} style={styles.equipmentImage} />
                      ) : (
                        <Text style={styles.equipmentIcon}>{item.icon}</Text>
                      )}
                      <Text style={styles.equipmentName}>{item.name}</Text>
                      <Text style={styles.equipmentType}>{item.type}</Text>
                      <View style={styles.streakContainer}>
                        <Flame size={14} color="#F59E0B" strokeWidth={2} />
                        <Text style={styles.streakText}>{item.current_streak}</Text>
                        <Text style={styles.streakLabel}>streak</Text>
                      </View>
                      {daysUntil !== null && (
                        <Text style={[styles.dueText, { color: getStatusColor(daysUntil) }]}>
                          {daysUntil < 0 ? 'Overdue' : `${daysUntil} days`}
                        </Text>
                      )}
                      {countdown && (
                        <View style={styles.countdownContainer}>
                          <Clock size={12} color="#9BA3AF" strokeWidth={2} />
                          <Text style={styles.countdownText}>
                            {countdown.hours > 0 && `${countdown.hours}h `}
                            {countdown.minutes}m
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        style={[styles.cardActionButton, styles.cardActionButtonLeft]}
                        onPress={() => {
                          console.log('Edit button pressed for:', item.name);
                          handleEditEquipment(item);
                        }}
                      >
                        <Edit3 size={16} color="#60A5FA" strokeWidth={2} />
                      </TouchableOpacity>
                      <View style={styles.cardActionSeparator} />
                      <TouchableOpacity
                        style={[styles.cardActionButton, styles.cardActionButtonRight]}
                        onPress={() => {
                          console.log('Delete button pressed for:', item.name);
                          handleDeleteEquipment(item);
                        }}
                      >
                        <Trash2 size={16} color="#EF4444" strokeWidth={2} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {activeTab === 'cleaning' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {supplies.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🧽</Text>
              <Text style={styles.emptyTitle}>No cleaning supplies added</Text>
              <Text style={styles.emptySubtitle}>Add supplies to track your{'\n'}cleaning inventory</Text>
              <TouchableOpacity style={styles.emptyButton} onPress={() => setShowAddSupplyModal(true)}>
                <Plus size={18} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.emptyButtonText}>Add Supply</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.suppliesList}>
              {supplies.map(supply => (
                <View key={supply.id} style={styles.supplyCard}>
                  <View style={styles.supplyHeader}>
                    <Text style={styles.supplyName}>{supply.name}</Text>
                    <View style={styles.supplyActions}>
                      <TouchableOpacity
                        style={styles.supplyActionButton}
                        onPress={() => handleEditSupply(supply)}
                      >
                        <Edit3 size={16} color="#60A5FA" strokeWidth={2} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.supplyActionButton}
                        onPress={() => handleDeleteSupply(supply)}
                      >
                        <Trash2 size={16} color="#EF4444" strokeWidth={2} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.supplyDetails}>
                    <Text style={styles.supplyQuantity}>Qty: {supply.quantity}</Text>
                    <Text style={styles.supplyType}>{supply.type}</Text>
                  </View>
                  {supply.description && <Text style={styles.supplyDescription}>{supply.description}</Text>}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {activeTab === 'schedule' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>Upcoming Cleanings</Text>
          {upcomingCleanings.map(item => {
            const daysUntil = getDaysUntilDue(item.next_cleaning_due);
            return (
              <View key={item.id} style={styles.scheduleCard}>
                <View style={styles.scheduleLeft}>
                  <Text style={styles.scheduleIcon}>{item.icon}</Text>
                  <View style={styles.scheduleInfo}>
                    <Text style={styles.scheduleName}>{item.name}</Text>
                    <Text style={[styles.scheduleDue, { color: getStatusColor(daysUntil) }]}>
                      {daysUntil !== null && daysUntil < 0 ? 'Overdue' : `${daysUntil} days`}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.scheduleButton}
                  onPress={() => handleLogCleaning(item.id)}
                >
                  <Text style={styles.scheduleButtonText}>Log</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      )}

      {activeTab === 'history' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.historyHeader}>
            <Text style={styles.sectionTitle}>Cleaning History</Text>
            <TouchableOpacity style={styles.exportButton} onPress={exportToCSV}>
              <Download size={16} color="#7C3AED" strokeWidth={2} />
              <Text style={styles.exportText}>Export CSV</Text>
            </TouchableOpacity>
          </View>
          {cleaningLogs.map(log => (
            <View key={log.id} style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyName}>{log.equipment_name}</Text>
                <Text style={styles.historyDate}>
                  {new Date(log.cleaned_at).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.historyType}>{log.equipment_type}</Text>
              {log.notes && <Text style={styles.historyNotes}>{log.notes}</Text>}
              <View style={styles.historyStreak}>
                <Text style={styles.historyStreakText}>
                  Streak: {log.streak_before} → {log.streak_after}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={showAddEquipmentModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Equipment</Text>
              <TouchableOpacity onPress={() => setShowAddEquipmentModal(false)}>
                <X size={24} color="#9BA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Equipment Name</Text>
              <TextInput
                style={styles.input}
                value={newEquipment.name}
                onChangeText={(text) => setNewEquipment({...newEquipment, name: text})}
                placeholder="Enter equipment name"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Type</Text>
              <View style={styles.typesGrid}>
                {EQUIPMENT_TYPES.map(type => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeChip, newEquipment.type === type && styles.typeChipActive]}
                    onPress={() => setNewEquipment({...newEquipment, type, icon: EQUIPMENT_ICONS[type]})}
                  >
                    <Text style={styles.typeEmoji}>{EQUIPMENT_ICONS[type]}</Text>
                    <Text style={[styles.typeText, newEquipment.type === type && styles.typeTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Cleaning Requirements</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={newEquipment.description}
                onChangeText={(text) => setNewEquipment({...newEquipment, description: text})}
                placeholder="Special cleaning instructions or requirements..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <Text style={styles.inputLabel}>Equipment Photo</Text>
              {newEquipment.photo_url ? (
                <View style={styles.photoPreviewContainer}>
                  <Image source={{ uri: newEquipment.photo_url }} style={styles.photoPreview} />
                  <TouchableOpacity
                    style={styles.changePhotoButton}
                    onPress={pickImage}
                  >
                    <ImageIcon size={16} color="#FFFFFF" strokeWidth={2} />
                    <Text style={styles.changePhotoText}>Change Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => setNewEquipment({...newEquipment, photo_url: ''})}
                  >
                    <X size={16} color="#EF4444" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.uploadButton} onPress={pickImage}>
                  <Upload size={24} color="#60A5FA" strokeWidth={2} />
                  <Text style={styles.uploadButtonText}>Choose from Device</Text>
                  <Text style={styles.uploadButtonSubtext}>or enter URL below</Text>
                </TouchableOpacity>
              )}
              <TextInput
                style={styles.input}
                value={newEquipment.photo_url}
                onChangeText={(text) => setNewEquipment({...newEquipment, photo_url: text})}
                placeholder="https://example.com/photo.jpg"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Cleaning Frequency</Text>
              <View style={styles.frequencyInputContainer}>
                <TextInput
                  style={[styles.input, styles.frequencyInput]}
                  value={String(newEquipment.cleaning_frequency_days)}
                  onChangeText={(text) => setNewEquipment({...newEquipment, cleaning_frequency_days: parseInt(text) || 1})}
                  keyboardType="numeric"
                  placeholder="30"
                  placeholderTextColor="#6B7280"
                />
                <Text style={styles.frequencyLabel}>days</Text>
              </View>
              <Text style={styles.frequencyHint}>How often should this equipment be cleaned?</Text>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Enable notifications</Text>
                <Switch
                  value={newEquipment.notifications_enabled}
                  onValueChange={(value) => setNewEquipment({...newEquipment, notifications_enabled: value})}
                  trackColor={{ false: '#374151', true: '#7C3AED' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Show on profile</Text>
                <Switch
                  value={newEquipment.show_on_profile}
                  onValueChange={(value) => setNewEquipment({...newEquipment, show_on_profile: value})}
                  trackColor={{ false: '#374151', true: '#7C3AED' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <TouchableOpacity style={styles.saveButton} onPress={handleAddEquipment}>
                <Text style={styles.saveButtonText}>Add Equipment</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showAddSupplyModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Cleaning Supply</Text>
              <TouchableOpacity onPress={() => setShowAddSupplyModal(false)}>
                <X size={24} color="#9BA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Supply Name</Text>
              <TextInput
                style={styles.input}
                value={newSupply.name}
                onChangeText={(text) => setNewSupply({...newSupply, name: text})}
                placeholder="Enter supply name"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Type</Text>
              <View style={styles.typesGrid}>
                {SUPPLY_TYPES.map(type => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeChip, newSupply.type === type && styles.typeChipActive]}
                    onPress={() => setNewSupply({...newSupply, type})}
                  >
                    <Text style={[styles.typeText, newSupply.type === type && styles.typeTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Quantity</Text>
              <TextInput
                style={styles.input}
                value={String(newSupply.quantity)}
                onChangeText={(text) => setNewSupply({...newSupply, quantity: parseInt(text) || 1})}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={newSupply.description}
                onChangeText={(text) => setNewSupply({...newSupply, description: text})}
                placeholder="Supply details..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <Text style={styles.inputLabel}>Photo</Text>
              {newSupply.photo_url ? (
                <View style={styles.photoPreviewContainer}>
                  <Image source={{ uri: newSupply.photo_url }} style={styles.photoPreview} />
                  <TouchableOpacity
                    style={styles.changePhotoButton}
                    onPress={pickSupplyImage}
                  >
                    <ImageIcon size={16} color="#FFFFFF" strokeWidth={2} />
                    <Text style={styles.changePhotoText}>Change Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => setNewSupply({...newSupply, photo_url: ''})}
                  >
                    <X size={16} color="#EF4444" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.uploadButton} onPress={pickSupplyImage}>
                  <Upload size={24} color="#60A5FA" strokeWidth={2} />
                  <Text style={styles.uploadButtonText}>Choose from Device</Text>
                  <Text style={styles.uploadButtonSubtext}>Optional</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.saveButton} onPress={handleAddSupply}>
                <Text style={styles.saveButtonText}>Add Supply</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showEditSupplyModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Cleaning Supply</Text>
              <TouchableOpacity onPress={() => setShowEditSupplyModal(false)}>
                <X size={24} color="#9BA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Supply Name</Text>
              <TextInput
                style={styles.input}
                value={editSupply.name}
                onChangeText={(text) => setEditSupply({...editSupply, name: text})}
                placeholder="Enter supply name"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Type</Text>
              <View style={styles.typesGrid}>
                {SUPPLY_TYPES.map(type => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeChip, editSupply.type === type && styles.typeChipActive]}
                    onPress={() => setEditSupply({...editSupply, type})}
                  >
                    <Text style={[styles.typeText, editSupply.type === type && styles.typeTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Quantity</Text>
              <TextInput
                style={styles.input}
                value={String(editSupply.quantity)}
                onChangeText={(text) => setEditSupply({...editSupply, quantity: parseInt(text) || 1})}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={editSupply.description}
                onChangeText={(text) => setEditSupply({...editSupply, description: text})}
                placeholder="Supply details..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity style={styles.saveButton} onPress={handleUpdateSupply}>
                <Text style={styles.saveButtonText}>Update Supply</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showDeleteSupplyConfirm} animationType="fade" transparent>
        <View style={styles.deleteOverlay}>
          <View style={styles.deleteModal}>
            <Text style={styles.deleteTitle}>Delete Supply?</Text>
            <Text style={styles.deleteMessage}>
              Are you sure you want to delete "{supplyToDelete?.name}"? This action cannot be undone.
            </Text>
            <View style={styles.deleteButtons}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                onPress={() => {
                  setShowDeleteSupplyConfirm(false);
                  setSupplyToDelete(null);
                }}
              >
                <Text style={styles.deleteCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteConfirmButton}
                onPress={confirmDeleteSupply}
              >
                <Text style={styles.deleteConfirmText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showDetailModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selectedEquipment && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedEquipment.name}</Text>
                  <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                    <X size={24} color="#9BA3AF" strokeWidth={2} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                  {selectedEquipment.photo_url ? (
                    <Image source={{ uri: selectedEquipment.photo_url }} style={styles.detailImage} />
                  ) : (
                    <View style={styles.detailIconContainer}>
                      <Text style={styles.detailIcon}>{selectedEquipment.icon}</Text>
                    </View>
                  )}

                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Type</Text>
                    <Text style={styles.detailValue}>{selectedEquipment.type}</Text>
                  </View>

                  {selectedEquipment.description && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Cleaning Requirements</Text>
                      <Text style={styles.detailValue}>{selectedEquipment.description}</Text>
                    </View>
                  )}

                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Cleaning Frequency</Text>
                    <Text style={styles.detailValue}>Every {selectedEquipment.cleaning_frequency_days} days</Text>
                  </View>

                  <View style={styles.detailStatsContainer}>
                    <View style={styles.detailStat}>
                      <Flame size={24} color="#F59E0B" strokeWidth={2} />
                      <Text style={styles.detailStatValue}>{selectedEquipment.current_streak}</Text>
                      <Text style={styles.detailStatLabel}>Current Streak</Text>
                    </View>
                    <View style={styles.detailStat}>
                      <Flame size={24} color="#10B981" strokeWidth={2} />
                      <Text style={styles.detailStatValue}>{selectedEquipment.best_streak}</Text>
                      <Text style={styles.detailStatLabel}>Best Streak</Text>
                    </View>
                  </View>

                  {selectedEquipment.last_cleaned_at && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Last Cleaned</Text>
                      <Text style={styles.detailValue}>
                        {new Date(selectedEquipment.last_cleaned_at).toLocaleDateString()}
                      </Text>
                    </View>
                  )}

                  {selectedEquipment.next_cleaning_due && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Next Cleaning Due</Text>
                      <Text style={[styles.detailValue, { color: getStatusColor(getDaysUntilDue(selectedEquipment.next_cleaning_due)) }]}>
                        {new Date(selectedEquipment.next_cleaning_due).toLocaleDateString()}
                      </Text>
                    </View>
                  )}

                  {(() => {
                    const status = cleaningStatuses[selectedEquipment.id];
                    const countdown = status?.timeRemaining > 0 ? getCountdownParts(status.timeRemaining) : null;

                    return countdown ? (
                      <View style={styles.detailRestriction}>
                        <Clock size={20} color="#F59E0B" strokeWidth={2} />
                        <View style={styles.detailRestrictionText}>
                          <Text style={styles.detailRestrictionTitle}>24-Hour Cleaning Restriction</Text>
                          <Text style={styles.detailRestrictionCountdown}>
                            Available in: {countdown.hours > 0 && `${countdown.hours}h `}
                            {countdown.minutes}m {countdown.seconds}s
                          </Text>
                        </View>
                      </View>
                    ) : null;
                  })()}

                  <View style={styles.detailActions}>
                    <TouchableOpacity
                      style={[
                        styles.detailActionButton,
                        !cleaningStatuses[selectedEquipment.id]?.canClean && styles.detailActionButtonDisabled
                      ]}
                      onPress={() => {
                        handleLogCleaning(selectedEquipment.id);
                        setShowDetailModal(false);
                      }}
                      disabled={!cleaningStatuses[selectedEquipment.id]?.canClean}
                    >
                      <Text style={[
                        styles.detailActionText,
                        !cleaningStatuses[selectedEquipment.id]?.canClean && styles.detailActionTextDisabled
                      ]}>
                        {cleaningStatuses[selectedEquipment.id]?.canClean ? 'Log Cleaning' : 'Cleaning Locked'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.detailActionButton, styles.editButton]}
                      onPress={handleEditEquipment}
                    >
                      <Text style={styles.detailActionText}>Edit</Text>
                    </TouchableOpacity>

                    {selectedEquipment.last_cleaned_at && (
                      <TouchableOpacity
                        style={[styles.detailActionButton, styles.resetButton]}
                        onPress={handleResetCleaningHistory}
                      >
                        <Text style={styles.resetButtonText}>Reset History</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[styles.detailActionButton, styles.deleteButton]}
                      onPress={handleDeleteEquipment}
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

      <Modal visible={showEditModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Equipment</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <X size={24} color="#9BA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Equipment Name</Text>
              <TextInput
                style={styles.input}
                value={editEquipment.name}
                onChangeText={(text) => setEditEquipment({...editEquipment, name: text})}
                placeholder="Enter equipment name"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Type</Text>
              <View style={styles.typesGrid}>
                {EQUIPMENT_TYPES.map(type => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeChip, editEquipment.type === type && styles.typeChipActive]}
                    onPress={() => setEditEquipment({...editEquipment, type, icon: EQUIPMENT_ICONS[type]})}
                  >
                    <Text style={styles.typeEmoji}>{EQUIPMENT_ICONS[type]}</Text>
                    <Text style={[styles.typeText, editEquipment.type === type && styles.typeTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Cleaning Requirements</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={editEquipment.description}
                onChangeText={(text) => setEditEquipment({...editEquipment, description: text})}
                placeholder="Special cleaning instructions or requirements..."
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={3}
              />

              <Text style={styles.inputLabel}>Equipment Photo</Text>
              {editEquipment.photo_url ? (
                <View style={styles.photoPreviewContainer}>
                  <Image source={{ uri: editEquipment.photo_url }} style={styles.photoPreview} />
                  <TouchableOpacity
                    style={styles.changePhotoButton}
                    onPress={pickEditImage}
                  >
                    <ImageIcon size={16} color="#FFFFFF" strokeWidth={2} />
                    <Text style={styles.changePhotoText}>Change Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => setEditEquipment({...editEquipment, photo_url: ''})}
                  >
                    <X size={16} color="#EF4444" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.uploadButton} onPress={pickEditImage}>
                  <Upload size={24} color="#60A5FA" strokeWidth={2} />
                  <Text style={styles.uploadButtonText}>Choose from Device</Text>
                  <Text style={styles.uploadButtonSubtext}>or enter URL below</Text>
                </TouchableOpacity>
              )}
              <TextInput
                style={styles.input}
                value={editEquipment.photo_url}
                onChangeText={(text) => setEditEquipment({...editEquipment, photo_url: text})}
                placeholder="https://example.com/photo.jpg"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Cleaning Frequency</Text>
              <View style={styles.frequencyInputContainer}>
                <TextInput
                  style={[styles.input, styles.frequencyInput]}
                  value={String(editEquipment.cleaning_frequency_days)}
                  onChangeText={(text) => setEditEquipment({...editEquipment, cleaning_frequency_days: parseInt(text) || 1})}
                  keyboardType="numeric"
                  placeholder="30"
                  placeholderTextColor="#6B7280"
                />
                <Text style={styles.frequencyLabel}>days</Text>
              </View>
              <Text style={styles.frequencyHint}>How often should this equipment be cleaned?</Text>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Enable notifications</Text>
                <Switch
                  value={editEquipment.notifications_enabled}
                  onValueChange={(value) => setEditEquipment({...editEquipment, notifications_enabled: value})}
                  trackColor={{ false: '#374151', true: '#7C3AED' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Show on profile</Text>
                <Switch
                  value={editEquipment.show_on_profile}
                  onValueChange={(value) => setEditEquipment({...editEquipment, show_on_profile: value})}
                  trackColor={{ false: '#374151', true: '#7C3AED' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <TouchableOpacity style={styles.saveButton} onPress={handleUpdateEquipment}>
                <Text style={styles.saveButtonText}>Update Equipment</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDeleteConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteConfirm(false)}
      >
        <View style={styles.deleteModalOverlay}>
          <View style={styles.deleteModalContent}>
            <View style={styles.deleteModalHeader}>
              <Trash2 size={24} color="#EF4444" strokeWidth={2} />
              <Text style={styles.deleteModalTitle}>Delete Equipment</Text>
            </View>
            <Text style={styles.deleteModalMessage}>
              Are you sure you want to delete "{equipmentToDelete?.name}"? This will also delete all cleaning history.
            </Text>
            <View style={styles.deleteModalButtons}>
              <TouchableOpacity
                style={styles.deleteModalCancelButton}
                onPress={() => {
                  setShowDeleteConfirm(false);
                  setEquipmentToDelete(null);
                }}
              >
                <Text style={styles.deleteModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteModalConfirmButton}
                onPress={confirmDelete}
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
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTextContainer: {
    gap: 2,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 16,
    color: '#9BA3AF',
    lineHeight: 16,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7C3AED',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1f2937',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#374151',
  },
  tabText: {
    color: '#9BA3AF',
    fontSize: 13,
    fontWeight: '500',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  tabAddButton: {
    width: 48,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#7C3AED',
    borderRadius: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  filtersContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  filterDropdown: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  dropdownText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 60,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#9BA3AF',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7C3AED',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  equipmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingBottom: 20,
  },
  equipmentCard: {
    width: '48%',
    backgroundColor: '#1f2937',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    overflow: 'hidden',
  },
  equipmentCardContent: {
    padding: 16,
    alignItems: 'center',
  },
  cardActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#374151',
  },
  cardActionButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
  },
  cardActionButtonLeft: {
    borderBottomLeftRadius: 12,
  },
  cardActionButtonRight: {
    borderBottomRightRadius: 12,
  },
  cardActionSeparator: {
    width: 1,
    backgroundColor: '#374151',
  },
  equipmentIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  equipmentImage: {
    width: '100%',
    height: 80,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#0f1623',
  },
  equipmentName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
    textAlign: 'center',
  },
  equipmentType: {
    fontSize: 12,
    color: '#9BA3AF',
    marginBottom: 12,
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  streakText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F59E0B',
  },
  streakLabel: {
    fontSize: 12,
    color: '#9BA3AF',
  },
  dueText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 12,
  },
  logButton: {
    backgroundColor: '#374151',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    width: '100%',
  },
  logButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  suppliesList: {
    gap: 12,
    paddingBottom: 20,
  },
  supplyCard: {
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  supplyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  supplyName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
  },
  supplyActions: {
    flexDirection: 'row',
    gap: 12,
  },
  supplyActionButton: {
    padding: 6,
  },
  supplyDetails: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  supplyQuantity: {
    fontSize: 14,
    color: '#60A5FA',
  },
  supplyType: {
    fontSize: 12,
    color: '#9BA3AF',
  },
  supplyDescription: {
    fontSize: 13,
    color: '#D1D5DB',
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  scheduleCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 12,
  },
  scheduleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  scheduleIcon: {
    fontSize: 32,
  },
  scheduleInfo: {
    flex: 1,
  },
  scheduleName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  scheduleDue: {
    fontSize: 12,
    fontWeight: '600',
  },
  scheduleButton: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  scheduleButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#1f2937',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#7C3AED',
  },
  exportText: {
    color: '#7C3AED',
    fontSize: 12,
    fontWeight: '600',
  },
  historyCard: {
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 12,
  },
  historyName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  historyDate: {
    fontSize: 12,
    color: '#9BA3AF',
  },
  historyType: {
    fontSize: 12,
    color: '#60A5FA',
    marginTop: 4,
    marginBottom: 8,
  },
  historyNotes: {
    fontSize: 13,
    color: '#D1D5DB',
    marginBottom: 8,
    lineHeight: 18,
  },
  historyStreak: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#374151',
  },
  historyStreakText: {
    fontSize: 12,
    color: '#F59E0B',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1a2332',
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
    color: '#FFFFFF',
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#0f1623',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  typesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
    gap: 6,
  },
  typeChipActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#7C3AED',
  },
  typeEmoji: {
    fontSize: 16,
  },
  typeText: {
    color: '#9BA3AF',
    fontSize: 12,
    fontWeight: '500',
  },
  typeTextActive: {
    color: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
  switchLabel: {
    fontSize: 14,
    color: '#FFFFFF',
  },
  saveButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 20,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  uploadButton: {
    backgroundColor: '#1f2937',
    borderWidth: 2,
    borderColor: '#374151',
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 32,
    alignItems: 'center',
    marginBottom: 12,
  },
  uploadButtonText: {
    color: '#60A5FA',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  uploadButtonSubtext: {
    color: '#9BA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  photoPreviewContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  photoPreview: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    backgroundColor: '#1f2937',
  },
  changePhotoButton: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    gap: 6,
  },
  changePhotoText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  removePhotoButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    backgroundColor: '#1f2937',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  frequencyInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  frequencyInput: {
    flex: 1,
  },
  frequencyLabel: {
    color: '#9BA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  frequencyHint: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 6,
    fontStyle: 'italic',
  },
  detailImage: {
    width: '100%',
    height: 250,
    borderRadius: 12,
    marginBottom: 20,
    backgroundColor: '#0f1623',
  },
  detailIconContainer: {
    width: '100%',
    height: 200,
    backgroundColor: '#1f2937',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  detailIcon: {
    fontSize: 80,
  },
  detailSection: {
    marginBottom: 20,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9BA3AF',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  detailValue: {
    fontSize: 16,
    color: '#FFFFFF',
    lineHeight: 24,
  },
  detailStatsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  detailStat: {
    flex: 1,
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#374151',
  },
  detailStatValue: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 8,
    marginBottom: 4,
  },
  detailStatLabel: {
    fontSize: 12,
    color: '#9BA3AF',
    textAlign: 'center',
  },
  detailActions: {
    gap: 12,
    marginTop: 20,
    marginBottom: 20,
  },
  detailActionButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  detailActionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  editButton: {
    backgroundColor: '#374151',
  },
  resetButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  resetButtonText: {
    color: '#F59E0B',
    fontSize: 14,
    fontWeight: '600',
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
  countdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#1f2937',
    borderRadius: 4,
  },
  countdownText: {
    fontSize: 11,
    color: '#9BA3AF',
    fontWeight: '600',
  },
  detailRestriction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F59E0B',
    marginBottom: 20,
  },
  detailRestrictionText: {
    flex: 1,
  },
  detailRestrictionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F59E0B',
    marginBottom: 4,
  },
  detailRestrictionCountdown: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  detailActionButtonDisabled: {
    backgroundColor: '#374151',
    opacity: 0.5,
  },
  detailActionTextDisabled: {
    color: '#9BA3AF',
  },
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  deleteModalContent: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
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
    fontSize: 16,
    color: '#D1D5DB',
    marginBottom: 24,
    lineHeight: 24,
  },
  deleteModalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  deleteModalCancelButton: {
    flex: 1,
    backgroundColor: '#374151',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteModalCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  deleteModalConfirmButton: {
    flex: 1,
    backgroundColor: '#EF4444',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteModalConfirmText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
