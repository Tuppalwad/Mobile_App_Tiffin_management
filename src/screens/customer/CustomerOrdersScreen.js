/**
 * Customer Orders Screen
 * Shows order history with live status timeline tracking
 */

import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Image,
  Modal,
} from 'react-native';
import { CustomAlert } from "../../components/CustomAlert";
import { Check, Package, CreditCard, Receipt, X } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card, Badge } from '../../components/Card';
import { Button } from '../../components/Button';
import { COLORS, SIZES, FONTS } from '../../constants/theme';
import { customerApi } from '../../api/customerApi';
import { useNotificationAutoRefresh } from '../../services/notificationEvents';
import { generateIdempotencyKey } from '../../utils/idempotency';

const STATUS_STEPS = [
  { key: 'order_received', label: 'Received' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'tiffin_ready', label: 'Ready' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export const CustomerOrdersScreen = () => {
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'transactions'
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState({
    ordersPaidTotal: 0,
    plansPaidTotal: 0,
    totalPaid: 0,
    ordersPendingTotal: 0,
    plansPendingTotal: 0,
  });
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'extra_order' | 'subscription'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Pay Modal State
  const [payModalVisible, setPayModalVisible] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paying, setPaying] = useState(false);
  const payIdempotencyKeyRef = useRef(null);

  const fetchOrders = useCallback(async () => {
    try {
      const [ordersRes, paymentsRes] = await Promise.all([
        customerApi.getOrders(),
        customerApi.getPayments().catch(() => null),
      ]);
      setOrders(ordersRes.data.items || []);
      if (paymentsRes?.data) {
        const pData = paymentsRes.data;
        if (Array.isArray(pData)) {
          setPayments(pData);
        } else {
          setPayments(pData.items || []);
          if (pData.summary) setPaymentSummary(pData.summary);
        }
      }
    } catch (err) {
      console.warn('Error fetching customer orders:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch orders when user navigates to this screen
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders])
  );

  // Real-time auto refresh when push notification arrives (e.g. preparing -> ready -> out_for_delivery)
  useNotificationAutoRefresh(['order', 'payment', 'ORDER_STATUS_UPDATED', 'ORDER_CANCELLED', 'NEW_ORDER'], fetchOrders);

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders();
  };

  const pendingOrders = orders.filter(
    (o) => o.order_status !== 'cancelled' && o.payment_status !== 'paid'
  );
  const totalAmountToPay = pendingOrders.reduce(
    (sum, o) => sum + parseFloat(o.total_amount || 0),
    0
  );

  const handleOpenPayModal = () => {
    payIdempotencyKeyRef.current = null;
    setPaymentMethod('upi');
    setPayModalVisible(true);
  };

  const handleConfirmPay = async () => {
    if (pendingOrders.length === 0 || paying) return;
    setPaying(true);
    try {
      if (!payIdempotencyKeyRef.current) {
        payIdempotencyKeyRef.current = generateIdempotencyKey('pay');
      }
      await customerApi.payOrders(
        {
          order_ids: pendingOrders.map((o) => o.id),
          payment_method: paymentMethod,
        },
        {
          headers: { 'Idempotency-Key': payIdempotencyKeyRef.current },
        }
      );
      payIdempotencyKeyRef.current = null;
      setPaying(false);
      setPayModalVisible(false);
      await fetchOrders();
      CustomAlert.alert(
        'Payment Successful',
        `₹${totalAmountToPay.toFixed(2)} marked as paid and added to your Transaction History.`
      );
    } catch (err) {
      setPaying(false);
      CustomAlert.alert('Payment Error', err.message || 'Could not record payment');
    }
  };

  const handleCancelOrder = (orderId) => {
    CustomAlert.alert('Cancel Order', 'Are you sure you want to cancel this order?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await customerApi.cancelOrder(orderId);
            fetchOrders();
            CustomAlert.alert('Order Cancelled', 'Your order was successfully cancelled.');
          } catch (err) {
            CustomAlert.alert('Cannot Cancel', err.message || 'Order is already being prepared.');
          }
        },
      },
    ]);
  };

  const getStatusIndex = (status) => {
    return STATUS_STEPS.findIndex((s) => s.key === status);
  };

  const renderOrder = ({ item }) => {
    const currentStepIdx = getStatusIndex(item.order_status);
    const isCancelled = item.order_status === 'cancelled';

    return (
      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.orderNumber}>#{item.order_number}</Text>
            <Text style={styles.providerName}>
              From: {item.owner?.ownerProfile?.business_name || 'Tiffin Provider'}
            </Text>
          </View>
          <Badge text={item.order_status} status={item.order_status} />
        </View>

        {/* Live Status Tracker Bar (if not cancelled) */}
        {!isCancelled && (
          <View style={styles.trackerContainer}>
            <View style={styles.stepLabelsRow}>
              {STATUS_STEPS.map((step, idx) => {
                const isPassed = idx <= currentStepIdx;
                const isCurrent = idx === currentStepIdx;
                return (
                  <View key={step.key} style={styles.stepItem}>
                    <View
                      style={[
                        styles.stepDot,
                        isPassed && styles.stepDotPassed,
                        isCurrent && styles.stepDotCurrent,
                      ]}
                    >
                      {isPassed ? (
                        <Check size={12} color="#FFF" />
                      ) : (
                        <Text style={styles.stepDotText}>{idx + 1}</Text>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.stepLabel,
                        isPassed && styles.stepLabelPassed,
                        isCurrent && styles.stepLabelCurrent,
                      ]}
                      numberOfLines={1}
                    >
                      {step.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Food Items */}
        <View style={styles.itemsBox}>
          {(item.orderItems || item.items || []).map((fi, idx) => (
            <View key={idx} style={styles.itemRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                {fi.menuItem?.image_url ? (
                  <Image
                    source={{ uri: fi.menuItem.image_url }}
                    style={{ width: 36, height: 36, borderRadius: 6, marginRight: 8, backgroundColor: COLORS.chipBg }}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemText}>
                    {fi.quantity}x {fi.item_name}
                  </Text>
                  {fi.unit_price ? (
                    <Text style={{ fontSize: 11, color: COLORS.textSecondary }}>
                      ₹{fi.unit_price} each
                    </Text>
                  ) : null}
                </View>
              </View>
              <Text style={styles.itemPrice}>₹{fi.total_price}</Text>
            </View>
          ))}
        </View>

        {item.delivery_type === 'delivery' && item.delivery_address ? (
          <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 8 }}>
            Delivery to: {item.delivery_address}
          </Text>
        ) : null}
        {item.notes ? (
          <Text style={{ fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic', marginTop: 4 }}>
            Note: {item.notes}
          </Text>
        ) : null}

        {/* Order Details & Total */}
        <View style={styles.footerRow}>
          <Text style={[styles.orderDate, { flex: 1, marginRight: 8 }]}>
            {item.order_date}
            {(() => {
              const raw = item.created_at || item.createdAt;
              if (!raw) return '';
              const d = new Date(raw);
              if (Number.isNaN(d.getTime())) return '';
              return ` • ${d.toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })}`;
            })()}
            {item.meal_timing ? ` • ${item.meal_timing.toUpperCase()}` : ''}
            {item.delivery_type ? ` • ${item.delivery_type.toUpperCase()}` : ''}
          </Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.grandTotal}>₹{item.total_amount}</Text>
            {item.order_status !== 'cancelled' && (
              <Badge
                text={item.payment_status === 'paid' ? 'Paid' : 'Pending Pay'}
                status={item.payment_status === 'paid' ? 'paid' : 'pending'}
                style={{ marginTop: 4 }}
              />
            )}
          </View>
        </View>

        {/* Cancel button if still received */}
        {item.order_status === 'order_received' && (
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => handleCancelOrder(item.id)}
          >
            <Text style={styles.cancelText}>Cancel Order</Text>
          </TouchableOpacity>
        )}
      </Card>
    );
  };

  const filteredPayments = payments.filter((p) => {
    if (txFilter === 'all') return true;
    return p.payment_purpose === txFilter;
  });

  const renderTransaction = ({ item }) => {
    const isPlan = item.payment_purpose === 'subscription';
    const ownerName =
      item.owner?.ownerProfile?.business_name || item.owner?.name || 'Kitchen';
    return (
      <Card style={styles.card}>
        <View style={styles.txHeader}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.txOwner}>{ownerName}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <View style={[styles.purposePill, isPlan ? styles.purposePlan : styles.purposeOrder]}>
                <Text
                  style={[
                    styles.purposePillText,
                    isPlan ? styles.purposePlanText : styles.purposeOrderText,
                  ]}
                >
                  {isPlan ? 'Subscription Plan' : 'Food Order'}
                </Text>
              </View>
              <Text style={styles.txMethod}>
                {(item.payment_method || 'upi').toUpperCase()}
              </Text>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.txAmount}>₹{item.amount}</Text>
            <Badge
              text={item.payment_status || 'paid'}
              status={item.payment_status || 'paid'}
              style={{ marginTop: 4 }}
            />
          </View>
        </View>

        {item.notes ? (
          <Text style={styles.txNotes}>{item.notes}</Text>
        ) : null}

        <View style={styles.txFooter}>
          <Text style={styles.txMeta}>Date: {item.payment_date || '-'}</Text>
          {item.transaction_id ? (
            <Text style={styles.txMeta}>ID: {item.transaction_id}</Text>
          ) : null}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Tabs: Orders vs Transactions */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'orders' && styles.tabItemActive]}
          onPress={() => setActiveTab('orders')}
        >
          <Package size={16} color={activeTab === 'orders' ? COLORS.primary : COLORS.textSecondary} />
          <Text style={[styles.tabText, activeTab === 'orders' && styles.tabTextActive]}>
            My Orders ({orders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'transactions' && styles.tabItemActive]}
          onPress={() => setActiveTab('transactions')}
        >
          <Receipt size={16} color={activeTab === 'transactions' ? COLORS.primary : COLORS.textSecondary} />
          <Text style={[styles.tabText, activeTab === 'transactions' && styles.tabTextActive]}>
            Transactions ({payments.length})
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'orders' ? (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderOrder}
          contentContainerStyle={styles.container}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
          ListHeaderComponent={
            <View>
              <View style={styles.header}>
                <Text style={styles.title}>My Orders</Text>
                <Text style={styles.subtitle}>Track your daily meal deliveries in real time</Text>
              </View>

              {totalAmountToPay > 0 && (
                <Card style={styles.paySummaryCard}>
                  <View style={styles.paySummaryRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paySummaryLabel}>
                        Total Need to Pay ({pendingOrders.length}{' '}
                        {pendingOrders.length === 1 ? 'order' : 'orders'})
                      </Text>
                      <Text style={styles.paySummaryAmount}>
                        ₹{totalAmountToPay.toFixed(2)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.payNowBtn}
                      onPress={handleOpenPayModal}
                    >
                      <CreditCard size={16} color="#FFF" />
                      <Text style={styles.payNowBtnText}>Mark as Paid</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              )}
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
            ) : (
              <View style={styles.emptyContainer}>
                <Package size={48} color={COLORS.textMuted} style={{ marginBottom: 12 }} />
                <Text style={styles.emptyTitle}>No Orders Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Your daily and extra food orders will show up here.
                </Text>
              </View>
            )
          }
        />
      ) : (
        <FlatList
          data={filteredPayments}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderTransaction}
          contentContainerStyle={styles.container}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
          ListHeaderComponent={
            <View>
              <View style={styles.header}>
                <Text style={styles.title}>Transaction History</Text>
                <Text style={styles.subtitle}>Separate totals for food orders and plans</Text>
              </View>

              {/* Separate Paid Totals: Orders vs Plans */}
              <View style={styles.summaryGrid}>
                <Card style={[styles.summaryBox, { borderLeftWidth: 4, borderLeftColor: COLORS.primary }]}>
                  <Text style={styles.summaryLabel}>Orders Paid</Text>
                  <Text style={[styles.summaryVal, { color: COLORS.primary }]}>
                    ₹{Number(paymentSummary.ordersPaidTotal || 0).toFixed(2)}
                  </Text>
                  {totalAmountToPay > 0 && (
                    <Text style={styles.summaryPending}>
                      Pending: ₹{totalAmountToPay.toFixed(2)}
                    </Text>
                  )}
                </Card>

                <Card style={[styles.summaryBox, { borderLeftWidth: 4, borderLeftColor: COLORS.secondary }]}>
                  <Text style={styles.summaryLabel}>Plans Paid</Text>
                  <Text style={[styles.summaryVal, { color: COLORS.secondary }]}>
                    ₹{Number(paymentSummary.plansPaidTotal || 0).toFixed(2)}
                  </Text>
                  {Number(paymentSummary.plansPendingTotal || 0) > 0 && (
                    <Text style={styles.summaryPending}>
                      Pending: ₹{Number(paymentSummary.plansPendingTotal).toFixed(2)}
                    </Text>
                  )}
                </Card>
              </View>

              {/* Filter Chips */}
              <View style={styles.filterRow}>
                {[
                  { key: 'all', label: 'All' },
                  { key: 'extra_order', label: 'Orders' },
                  { key: 'subscription', label: 'Plans' },
                ].map((f) => {
                  const active = txFilter === f.key;
                  return (
                    <TouchableOpacity
                      key={f.key}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setTxFilter(f.key)}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
            ) : (
              <View style={styles.emptyContainer}>
                <Receipt size={48} color={COLORS.textMuted} style={{ marginBottom: 12 }} />
                <Text style={styles.emptyTitle}>No Transactions Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Your paid orders and subscription plan payments will appear here.
                </Text>
              </View>
            )
          }
        />
      )}

      {/* Payment Confirmation Modal */}
      <Modal
        visible={payModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !paying && setPayModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Pay Pending Orders</Text>
              <TouchableOpacity onPress={() => !paying && setPayModalVisible(false)}>
                <X size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSub}>
              {pendingOrders.length} pending {pendingOrders.length === 1 ? 'order' : 'orders'} • Total: ₹{totalAmountToPay.toFixed(2)}
            </Text>

            <Text style={styles.methodLabel}>Select Payment Method</Text>
            <View style={styles.methodRow}>
              {['upi', 'online', 'cash'].map((m) => {
                const active = paymentMethod === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.methodBtn, active && styles.methodBtnActive]}
                    onPress={() => setPaymentMethod(m)}
                  >
                    <Text style={[styles.methodBtnText, active && styles.methodBtnTextActive]}>
                      {m.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Button
              title={`Confirm Paid (₹${totalAmountToPay.toFixed(2)})`}
              onPress={handleConfirmPay}
              loading={paying}
              style={{ marginTop: 18 }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    ...FONTS.h2,
    color: COLORS.text,
  },
  subtitle: {
    ...FONTS.subtitle,
    marginTop: 2,
  },
  card: {
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  orderNumber: {
    ...FONTS.h3,
    color: COLORS.text,
  },
  providerName: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  trackerContainer: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: SIZES.radiusSm,
    marginVertical: 8,
  },
  stepLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stepItem: {
    alignItems: 'center',
    flex: 1,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E0E0E0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepDotPassed: {
    backgroundColor: COLORS.secondary,
  },
  stepDotCurrent: {
    backgroundColor: COLORS.primary,
  },
  stepDotText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  stepLabel: {
    fontSize: 9,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  stepLabelPassed: {
    color: COLORS.secondary,
    fontWeight: '700',
  },
  stepLabelCurrent: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  itemsBox: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.divider,
    paddingVertical: 10,
    marginVertical: 10,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  itemText: {
    fontSize: 14,
    color: COLORS.text,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  grandTotal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },
  cancelBtn: {
    marginTop: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: SIZES.radiusSm,
  },
  cancelText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 50,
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
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: COLORS.primary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  paySummaryCard: {
    marginBottom: 14,
    backgroundColor: '#FFF8F2',
    borderWidth: 1,
    borderColor: '#FFE0B2',
  },
  paySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  paySummaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  paySummaryAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 2,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: SIZES.radiusMd,
  },
  payNowBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  summaryBox: {
    flex: 1,
    padding: 12,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  summaryVal: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  summaryPending: {
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
    marginTop: 3,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: SIZES.radiusFull,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  txHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  txOwner: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  purposePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: SIZES.radiusFull,
  },
  purposeOrder: {
    backgroundColor: '#FFF3E0',
  },
  purposePlan: {
    backgroundColor: '#E8F5E9',
  },
  purposePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  purposeOrderText: {
    color: COLORS.primary,
  },
  purposePlanText: {
    color: COLORS.secondary,
  },
  txMethod: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  txAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  txNotes: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  txFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  txMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: SIZES.radiusLg,
    borderTopRightRadius: SIZES.radiusLg,
    padding: 20,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    ...FONTS.h3,
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    marginBottom: 14,
  },
  methodLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 10,
  },
  methodBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: SIZES.radiusSm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  methodBtnActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFF3E0',
  },
  methodBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  methodBtnTextActive: {
    color: COLORS.primary,
  },
});

export default CustomerOrdersScreen;

