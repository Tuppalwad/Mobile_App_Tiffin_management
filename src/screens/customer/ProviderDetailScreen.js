/**
 * Provider Detail Screen
 * Shows kitchen profile, full menu, subscription plans, and add-to-cart actions
 */

import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Linking,
} from 'react-native';
import { CustomAlert } from "../../components/CustomAlert";
import {
  MessageCircle,
  CalendarDays,
  Check,
  ShoppingCart,
  ArrowRight,
  User,
  Phone,
  MapPin,
  Truck,
  Store,
  Clock,
  ArrowLeft,
} from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import { Card, Badge } from '../../components/Card';
import { Button } from '../../components/Button';
import { VegIndicator } from '../../components/VegIndicator';
import { COLORS, SIZES, FONTS } from '../../constants/theme';
import { customerApi } from '../../api/customerApi';
import { chatApi } from '../../api/chatApi';
import { addToCart, updateQuantity } from '../../store/slices/cartSlice';
import { formatKitchenHours } from '../../utils/timeUtils';
import { generateIdempotencyKey } from '../../utils/idempotency';

export const ProviderDetailScreen = ({ route, navigation }) => {
  const { providerId } = route.params;
  const dispatch = useDispatch();
  const cart = useSelector((state) => state.cart);

  const [activeTab, setActiveTab] = useState('menu'); // 'menu' | 'plans'
  const [data, setData] = useState(null);
  const [activeSubPlanIds, setActiveSubPlanIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const subIdempotencyKeysRef = useRef({});

  useFocusEffect(
    useCallback(() => {
      const fetchDetails = async () => {
        try {
          const [response, subsRes] = await Promise.all([
            customerApi.getProviderDetails(providerId),
            customerApi.getSubscriptions({ status: 'active' }).catch(() => ({ data: [] })),
          ]);
          setData(response.data);
          const now = new Date();
          const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const activeIds = (subsRes.data || [])
            .filter((s) => s.status === 'active' && (!s.end_date || s.end_date >= todayStr))
            .map((s) => s.plan_id);
          setActiveSubPlanIds(activeIds);
        } catch (err) {
          CustomAlert.alert('Error', err.message || 'Could not load provider details.');
        } finally {
          setLoading(false);
        }
      };

      fetchDetails();
    }, [providerId])
  );

  const handleSubscribe = async (plan) => {
    if (activeSubPlanIds.includes(plan.id)) {
      CustomAlert.alert(
        'Already Subscribed',
        'You already have an active subscription for this plan.'
      );
      return;
    }

    CustomAlert.alert(
      'Confirm Subscription',
      `Subscribe to "${plan.name}" for ₹${plan.price} (${plan.duration_days || 30} Days)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm & Subscribe',
          onPress: async () => {
            setSubscribing(true);
            try {
              const now = new Date();
              const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
              if (!subIdempotencyKeysRef.current[plan.id]) {
                subIdempotencyKeysRef.current[plan.id] = generateIdempotencyKey('sub');
              }
              await customerApi.createSubscription(
                {
                  owner_id: providerId,
                  plan_id: plan.id,
                  start_date: today,
                  notes: 'Subscribed via app',
                },
                {
                  headers: {
                    'Idempotency-Key': subIdempotencyKeysRef.current[plan.id],
                  },
                }
              );
              delete subIdempotencyKeysRef.current[plan.id];
              setActiveSubPlanIds((prev) => [...prev, plan.id]);
              setSubscribing(false);
              CustomAlert.alert('Subscribed!', 'Your monthly tiffin plan is now active.', [
                {
                  text: 'View Subscriptions',
                  onPress: () =>
                    navigation.navigate('CustomerTabs', {
                      screen: 'CustomerSubscriptions',
                    }),
                },
              ]);
            } catch (err) {
              setSubscribing(false);
              CustomAlert.alert('Error', err.message || 'Subscription failed');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const { provider, menu = [], plans = [] } = data || {};
  const kitchenHours = formatKitchenHours(provider?.opening_time, provider?.closing_time);
  const canDeliver = provider?.delivery_available !== false;
  const canPickup = provider?.pickup_available !== false;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Back Button */}
        <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
          <ArrowLeft size={16} color={COLORS.primary} />
          <Text style={styles.backText}>Back to Providers</Text>
        </TouchableOpacity>

        {/* Kitchen Profile Card */}
        <Card style={styles.profileCard}>
          <Text style={styles.businessName}>{provider?.business_name}</Text>
          {(provider?.user?.name || provider?.user?.phone) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 4, marginBottom: 4 }}>
              {provider?.user?.name ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <User size={13} color={COLORS.textSecondary} />
                  <Text style={styles.address}>{provider.user.name}</Text>
                </View>
              ) : null}
              {provider?.user?.phone ? (
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    const phoneUrl = `tel:${String(provider.user.phone).replace(/\s+/g, '')}`;
                    Linking.openURL(phoneUrl).catch(() => {
                      CustomAlert.alert('Dialer Unavailable', 'Could not open the phone dialer.');
                    });
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                >
                  <Phone size={15} color={COLORS.primary} strokeWidth={2.5} />
                  <Text style={[styles.address, { color: COLORS.primary, fontWeight: '700' }]}>
                    {provider.user.phone}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <MapPin size={13} color={COLORS.textSecondary} />
            <Text style={[styles.address, { flex: 1 }]}>
              {provider?.address || `${provider?.city || ''}, ${provider?.state || ''}`}
            </Text>
          </View>
          {provider?.description ? (
            <Text style={styles.desc}>{provider?.description}</Text>
          ) : null}

          <View style={styles.metaRow}>
            {canDeliver && (
              <View style={[styles.metaBadge, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                <Truck size={12} color={COLORS.primary} />
                <Text style={{ fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' }}>Doorstep Delivery</Text>
              </View>
            )}
            {canPickup && (
              <View style={[styles.metaBadge, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                <Store size={12} color={COLORS.primary} />
                <Text style={{ fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' }}>Kitchen Pickup</Text>
              </View>
            )}
            {kitchenHours ? (
              <View style={[styles.metaBadge, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                <Clock size={12} color={COLORS.primary} />
                <Text style={{ fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' }}>{kitchenHours}</Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            style={[styles.chatChefBtn, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]}
            onPress={async () => {
              try {
                const res = await chatApi.startDirectChat(provider?.user_id || providerId);
                if (res?.data?.id) {
                  navigation.navigate('ChatRoom', {
                    conversationId: res.data.id,
                    title: provider?.business_name || 'Chef',
                    type: 'direct',
                    peer: { id: provider?.user_id || providerId, displayName: provider?.business_name },
                  });
                }
              } catch (err) {
                CustomAlert.alert('Chat Unavailable', err.message || 'Could not start chat');
              }
            }}
          >
            <MessageCircle size={16} color={COLORS.primary} />
            <Text style={styles.chatChefBtnText}>Chat with Kitchen / Chef</Text>
          </TouchableOpacity>
        </Card>

        {/* Menu vs Plans Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            onPress={() => setActiveTab('menu')}
            style={[styles.tab, activeTab === 'menu' && styles.activeTab]}
          >
            <Text style={[styles.tabText, activeTab === 'menu' && styles.activeTabText]}>
              Daily Menu ({menu.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab('plans')}
            style={[styles.tab, activeTab === 'plans' && styles.activeTab]}
          >
            <Text style={[styles.tabText, activeTab === 'plans' && styles.activeTabText]}>
              Monthly Plans ({plans.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: Menu Items */}
        {activeTab === 'menu' && (
          <View>
            {menu.map((item) => {
              const cartItem = cart.items.find((i) => i.menuItemId === item.id);
              const qty = cartItem ? cartItem.quantity : 0;
              const isAvailable = item.is_available !== false;

              return (
                <Card
                  key={item.id}
                  style={[
                    styles.menuCard,
                    !isAvailable && { opacity: 0.65, backgroundColor: '#F3F4F6' },
                  ]}
                >
                  <View style={styles.itemHeader}>
                    {item.image_url ? (
                      <Image
                        source={{ uri: item.image_url }}
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: SIZES.radiusSm,
                          marginRight: 12,
                          backgroundColor: COLORS.chipBg,
                        }}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <VegIndicator isVeg={item.is_veg} showLabel={false} />
                        <Text style={styles.itemName}>{item.name}</Text>
                      </View>
                      <Text style={styles.itemCategory}>{item.category} • {item.serving_size || '1 person'}</Text>
                      {!isAvailable && (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.danger, marginTop: 2 }}>
                          Unavailable Today
                        </Text>
                      )}
                    </View>
                    <Text style={styles.itemPrice}>₹{item.price}</Text>
                  </View>

                  {item.description ? (
                    <Text style={styles.itemDesc}>{item.description}</Text>
                  ) : null}

                  <View style={styles.itemActionRow}>
                    {!isAvailable ? (
                      <View
                        style={[
                          styles.addCartBtn,
                          { borderColor: COLORS.border, backgroundColor: '#E5E7EB' },
                        ]}
                      >
                        <Text style={[styles.addCartText, { color: COLORS.textMuted }]}>
                          UNAVAILABLE TODAY
                        </Text>
                      </View>
                    ) : qty > 0 ? (
                      <View style={styles.qtyContainer}>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() =>
                            dispatch(updateQuantity({ menuItemId: item.id, quantity: qty - 1 }))
                          }
                        >
                          <Text style={styles.qtyBtnText}>−</Text>
                        </TouchableOpacity>
                        <Text style={styles.qtyValue}>{qty}</Text>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() =>
                            dispatch(updateQuantity({ menuItemId: item.id, quantity: qty + 1 }))
                          }
                        >
                          <Text style={styles.qtyBtnText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.addCartBtn}
                        onPress={() =>
                          dispatch(
                            addToCart({
                              providerId: provider.user_id,
                              providerName: provider.business_name,
                              item,
                            })
                          )
                        }
                      >
                        <Text style={styles.addCartText}>+ ADD TO CART</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* Tab 2: Subscription Plans */}
        {activeTab === 'plans' && (
          <View>
            {plans.map((plan) => (
              <Card key={plan.id} style={styles.planCard}>
                <View style={styles.planHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planName}>{plan.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <CalendarDays size={13} color={COLORS.textSecondary} />
                      <Text style={styles.planDuration}>
                        {plan.duration_days} Days Plan • Free Delivery
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.planPrice}>₹{plan.price}</Text>
                </View>

                {plan.description ? (
                  <Text style={styles.planDesc}>{plan.description}</Text>
                ) : null}

                {plan.planItems?.length > 0 && (
                  <View style={styles.inclusionBox}>
                    <Text style={styles.incTitle}>Included in this plan:</Text>
                    {plan.planItems.map((pi, idx) => (
                      <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginVertical: 1 }}>
                        <Check size={13} color={COLORS.success} />
                        <Text style={styles.incItem}>
                          {pi.quantity}x {pi.menuItem?.name || 'Tiffin Meal'}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                <Button
                  title={activeSubPlanIds.includes(plan.id) ? 'Already Subscribed (Active)' : 'Subscribe Now'}
                  onPress={() => handleSubscribe(plan)}
                  loading={subscribing}
                  disabled={activeSubPlanIds.includes(plan.id)}
                  style={{ marginTop: 12 }}
                />
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Floating Cart Button */}
      {cart.items.length > 0 && (
        <View style={styles.floatingCart}>
          <View>
            <Text style={styles.cartItemsCount}>
              {cart.items.reduce((acc, i) => acc + i.quantity, 0)} Items Added
            </Text>
            <Text style={styles.cartTotal}>
              ₹{cart.items.reduce((acc, i) => acc + i.price * i.quantity, 0)}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.checkoutBtn, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
            onPress={() =>
              navigation.navigate('CustomerTabs', {
                screen: 'CustomerCart',
              })
            }
          >
            <ShoppingCart size={15} color="#FFF" />
            <Text style={styles.checkoutText}>View Cart</Text>
            <ArrowRight size={15} color="#FFF" />
          </TouchableOpacity>
        </View>
      )}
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
    paddingBottom: 90,
  },
  backBtn: {
    marginBottom: 12,
  },
  backText: {
    fontSize: 15,
    color: COLORS.primary,
    fontWeight: '600',
  },
  profileCard: {
    marginBottom: 16,
  },
  businessName: {
    ...FONTS.h2,
    color: COLORS.text,
  },
  address: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginVertical: 4,
  },
  desc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  metaBadge: {
    fontSize: 12,
    backgroundColor: '#F5F5F5',
    color: COLORS.textSecondary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: SIZES.radiusSm,
    marginRight: 8,
    marginBottom: 6,
  },
  chatChefBtn: {
    marginTop: 10,
    backgroundColor: '#FFF3E0',
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: SIZES.radiusSm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  chatChefBtnText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusMd,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  activeTab: {
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusMd - 1,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  activeTabText: {
    color: '#FFF',
  },
  menuCard: {
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemName: {
    ...FONTS.h3,
    color: COLORS.text,
  },
  itemCategory: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  itemDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    lineHeight: 18,
  },
  itemActionRow: {
    alignItems: 'flex-end',
    marginTop: 12,
  },
  addCartBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: SIZES.radiusSm,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  addCartText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusSm,
  },
  qtyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  qtyBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  qtyValue: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 8,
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
  planDuration: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  planPrice: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
  },
  planDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  inclusionBox: {
    backgroundColor: '#F9FAFB',
    padding: 10,
    borderRadius: SIZES.radiusSm,
    marginTop: 10,
  },
  incTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  incItem: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginVertical: 1,
  },
  floatingCart: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    backgroundColor: COLORS.text,
    borderRadius: SIZES.radiusLg,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  cartItemsCount: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
  },
  cartTotal: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '800',
  },
  checkoutBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: SIZES.radiusMd,
  },
  checkoutText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default ProviderDetailScreen;
