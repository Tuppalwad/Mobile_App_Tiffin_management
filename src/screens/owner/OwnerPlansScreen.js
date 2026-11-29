/**
 * Owner Plans Screen
 * Allows creating and managing daily/monthly subscription plans
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { CustomAlert } from "../../components/CustomAlert";
import { Card, Badge } from '../../components/Card';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { KeyboardModalView } from '../../components/KeyboardModalView';
import { CalendarDays, Sun, Pencil, X, Check, Trash2 } from 'lucide-react-native';
import { COLORS, SIZES, FONTS } from '../../constants/theme';
import { ownerApi } from '../../api/ownerApi';
import { generateIdempotencyKey } from '../../utils/idempotency';

export const OwnerPlansScreen = () => {
  const [plans, setPlans] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);

  // Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [planType, setPlanType] = useState('monthly');
  const [price, setPrice] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [deliveryCharges, setDeliveryCharges] = useState('0');
  const [selectedMenuItemId, setSelectedMenuItemId] = useState(null);
  const planIdempotencyKeyRef = useRef(null);

  const resetForm = (itemsList = menuItems) => {
    planIdempotencyKeyRef.current = null;
    setEditingPlan(null);
    setName('');
    setDescription('');
    setPlanType('monthly');
    setPrice('');
    setDurationDays('30');
    setDeliveryCharges('0');
    setSelectedMenuItemId(itemsList.length > 0 ? itemsList[0].id : null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const openEditModal = (plan) => {
    setEditingPlan(plan);
    setName(plan.name || '');
    setDescription(plan.description || '');
    setPlanType(plan.plan_type || 'monthly');
    setPrice(plan.price !== undefined && plan.price !== null ? String(plan.price) : '');
    setDurationDays(
      plan.duration_days !== undefined && plan.duration_days !== null
        ? String(plan.duration_days)
        : '30'
    );
    setDeliveryCharges(
      plan.delivery_charges !== undefined && plan.delivery_charges !== null
        ? String(plan.delivery_charges)
        : '0'
    );
    const firstItemId =
      plan.planItems?.[0]?.menu_item_id ||
      plan.planItems?.[0]?.menuItem?.id ||
      (menuItems.length > 0 ? menuItems[0].id : null);
    setSelectedMenuItemId(firstItemId);
    setModalVisible(true);
  };

  const fetchData = useCallback(async () => {
    try {
      const [plansRes, menuRes] = await Promise.all([
        ownerApi.getPlans(),
        ownerApi.getMenuItems(),
      ]);
      setPlans(plansRes.data || []);
      setMenuItems(menuRes.data || []);
      if (menuRes.data?.length > 0) {
        setSelectedMenuItemId(menuRes.data[0].id);
      }
    } catch (err) {
      console.warn('Error fetching plans:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSavePlan = async () => {
    const parsedPrice = parseFloat(price);
    if (!name.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      CustomAlert.alert('Required Fields', 'Please enter a valid plan name and price.');
      return;
    }

    setSubmitting(true);
    try {
      const items = selectedMenuItemId
        ? [{ menu_item_id: selectedMenuItemId, quantity: 1 }]
        : [];

      const payload = {
        name: name.trim(),
        description: description.trim(),
        plan_type: planType,
        price: parsedPrice,
        duration_days: parseInt(durationDays, 10) || 30,
        delivery_charges: parseFloat(deliveryCharges) || 0,
        items,
      };

      if (editingPlan) {
        await ownerApi.updatePlan(editingPlan.id, payload);
      } else {
        if (!planIdempotencyKeyRef.current) {
          planIdempotencyKeyRef.current = generateIdempotencyKey('plan');
        }
        await ownerApi.createPlan(payload, {
          headers: { 'Idempotency-Key': planIdempotencyKeyRef.current },
        });
      }

      planIdempotencyKeyRef.current = null;
      setSubmitting(false);
      setModalVisible(false);
      resetForm();
      fetchData();
      CustomAlert.alert(
        'Success',
        editingPlan ? 'Subscription plan updated!' : 'Subscription plan created!'
      );
    } catch (err) {
      setSubmitting(false);
      CustomAlert.alert(
        'Error',
        err.message || `Failed to ${editingPlan ? 'update' : 'create'} plan`
      );
    }
  };

  const handleToggleAvailability = async (plan) => {
    const nextAvailable = plan.is_available === false;
    try {
      await ownerApi.updatePlan(plan.id, { is_available: nextAvailable });
      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, is_available: nextAvailable } : p))
      );
      CustomAlert.alert(
        'Updated',
        nextAvailable ? `"${plan.name}" is now active.` : `"${plan.name}" has been deactivated.`
      );
    } catch (err) {
      CustomAlert.alert('Error', err.message || 'Failed to update plan status');
    }
  };

  const handleDeletePlan = (id, planName) => {
    CustomAlert.alert(
      'Confirm Delete',
      `Are you sure you want to delete "${planName}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await ownerApi.deletePlan(id);
              setPlans((prev) => prev.filter((p) => p.id !== id));
            } catch (err) {
              CustomAlert.alert('Error', err.message || 'Failed to delete plan');
            }
          },
        },
      ]
    );
  };

  const renderPlan = ({ item }) => {
    const isPlanActive = item.is_available !== false;
    return (
      <Card style={[styles.planCard, !isPlanActive && { opacity: 0.72, backgroundColor: '#F9FAFB' }]}>
        <View style={styles.planHeader}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={styles.planName}>{item.name}</Text>
              <Badge
                text={isPlanActive ? 'Active' : 'Inactive'}
                status={isPlanActive ? 'active' : 'cancelled'}
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
              {item.plan_type === 'monthly' ? (
                <CalendarDays size={13} color={COLORS.textSecondary} />
              ) : (
                <Sun size={13} color={COLORS.warning} />
              )}
              <Text style={styles.planMeta}>
                {item.plan_type === 'monthly' ? 'Monthly Subscription' : 'Daily Plan'} • {item.duration_days} Days
              </Text>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.planPrice}>₹{item.price}</Text>
            <Text style={styles.perMonth}>per {item.duration_days} days</Text>
          </View>
        </View>

        {item.description ? (
          <Text style={styles.planDesc}>{item.description}</Text>
        ) : null}

        {item.planItems?.length > 0 && (
          <View style={styles.inclusionsBox}>
            <Text style={styles.inclusionsTitle}>Includes:</Text>
            {item.planItems.map((pi, idx) => (
              <Text key={idx} style={styles.inclusionItem}>
                • {pi.quantity}x {pi.menuItem?.name || 'Tiffin Meal'}
              </Text>
            ))}
          </View>
        )}

        <View style={styles.cardFooter}>
          <Text style={styles.deliveryInfo}>
            Delivery: {parseFloat(item.delivery_charges) === 0 ? 'Free' : `₹${item.delivery_charges}`}
          </Text>
          <View style={styles.footerActions}>
            <TouchableOpacity
              onPress={() => openEditModal(item)}
              style={[styles.editBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
            >
              <Pencil size={13} color={COLORS.primary} />
              <Text style={styles.editText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleToggleAvailability(item)}
              style={[
                styles.deleteBtn,
                !isPlanActive && { backgroundColor: '#E8F5E9' },
              ]}
            >
              <Text
                style={[
                  styles.deleteText,
                  !isPlanActive && { color: COLORS.secondary },
                ]}
              >
                {isPlanActive ? 'Deactivate' : 'Activate'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleDeletePlan(item.id, item.name)}
              style={{ padding: 6 }}
            >
              <Trash2 size={18} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Subscription Plans</Text>
          <Text style={styles.subtitle}>
            {plans.filter((p) => p.is_available !== false).length} Active Plans
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openCreateModal}
        >
          <Text style={styles.addBtnText}>+ New Plan</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={plans}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderPlan}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <CalendarDays size={48} color={COLORS.textMuted} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>No Subscription Plans</Text>
              <Text style={styles.emptySubtitle}>
                Create monthly meal subscriptions to get recurring daily customers.
              </Text>
            </View>
          }
        />
      )}

      {/* Create / Edit Plan Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setModalVisible(false);
          resetForm();
        }}
      >
        <KeyboardModalView style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingPlan ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setModalVisible(false);
                  resetForm();
                }}
              >
                <X size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalForm}>
              <Input
                label="Plan Name *"
                placeholder="e.g. Monthly Standard Lunch Plan"
                value={name}
                onChangeText={setName}
              />

              <Input
                label="Description"
                placeholder="e.g. 6 days a week wholesome homestyle lunch"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={2}
              />

              <View style={styles.twoCol}>
                <Input
                  label="Price (₹) *"
                  placeholder="2500"
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Input
                  label="Duration (Days)"
                  placeholder="30"
                  value={durationDays}
                  onChangeText={setDurationDays}
                  keyboardType="numeric"
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>

              <Input
                label="Delivery Charges (₹)"
                placeholder="0 for free delivery"
                value={deliveryCharges}
                onChangeText={setDeliveryCharges}
                keyboardType="numeric"
              />

              {menuItems.length > 0 && (
                <View style={{ marginBottom: 16 }}>
                  <Text style={styles.label}>Select Primary Meal Item</Text>
                  {menuItems.map((mi) => (
                    <TouchableOpacity
                      key={mi.id}
                      onPress={() => setSelectedMenuItemId(mi.id)}
                      style={[
                        styles.menuSelectItem,
                        selectedMenuItemId === mi.id && styles.activeMenuSelect,
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {selectedMenuItemId === mi.id ? (
                          <Check size={15} color={COLORS.primary} />
                        ) : (
                          <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: COLORS.textMuted }} />
                        )}
                        <Text style={[styles.menuSelectText, selectedMenuItemId === mi.id && styles.activeSelectText]}>
                          {mi.name} (₹{mi.price})
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Button
                title={editingPlan ? 'Update Subscription Plan' : 'Save Subscription Plan'}
                onPress={handleSavePlan}
                loading={submitting}
                style={{ marginTop: 10 }}
              />
            </ScrollView>
          </View>
        </KeyboardModalView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    ...FONTS.h2,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  addBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: SIZES.radiusMd,
  },
  addBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  planCard: {
    marginBottom: 14,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planName: {
    ...FONTS.h3,
    color: COLORS.text,
  },
  planMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  planPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primary,
  },
  perMonth: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  planDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 8,
    lineHeight: 18,
  },
  inclusionsBox: {
    backgroundColor: '#F9FAFB',
    padding: 10,
    borderRadius: SIZES.radiusSm,
    marginTop: 10,
  },
  inclusionsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  inclusionItem: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginVertical: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  deliveryInfo: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    borderRadius: SIZES.radiusSm,
    backgroundColor: '#FFF5EB',
  },
  editText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  deleteBtn: {
    padding: 6,
  },
  deleteText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    ...FONTS.h3,
    color: COLORS.text,
  },
  emptySubtitle: {
    ...FONTS.subtitle,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: SIZES.radiusLg,
    borderTopRightRadius: SIZES.radiusLg,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    ...FONTS.h3,
  },
  closeBtn: {
    fontSize: 20,
    color: COLORS.textSecondary,
    padding: 4,
  },
  modalForm: {
    padding: 20,
    paddingBottom: 40,
  },
  twoCol: {
    flexDirection: 'row',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  menuSelectItem: {
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusSm,
    marginBottom: 6,
  },
  activeMenuSelect: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFF8F2',
  },
  menuSelectText: {
    fontSize: 14,
    color: COLORS.text,
  },
  activeSelectText: {
    fontWeight: '700',
    color: COLORS.primary,
  },
});

export default OwnerPlansScreen;

