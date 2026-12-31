import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  getInventoryQty,
  getItemDisplayMeta,
  type GardenInventoryRow,
  type GardenOrderRow,
} from '@/services/gardenService';

interface OrderBoardModalProps {
  visible: boolean;
  orders: GardenOrderRow[];
  inventory: GardenInventoryRow[];
  busyOrderId: string | null;
  nowMs: number;
  onFulfill: (order: GardenOrderRow) => void;
  onTrash: (order: GardenOrderRow) => void;
  onClose: () => void;
}

export function OrderBoardModal({
  visible,
  orders,
  inventory,
  busyOrderId,
  nowMs,
  onFulfill,
  onTrash,
  onClose,
}: OrderBoardModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.boardFrame}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Image
                source={require('../../../assets/garden/order_board.png')}
                style={styles.headerIcon}
                resizeMode="contain"
              />
              <View>
                <Text style={styles.headerTitle}>Papan Pesanan & Truk</Text>
                <Text style={styles.headerSub}>
                  Hadiah +45% Koin & +65% XP untuk pasangan!
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#FFF8EC" />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
          >
            {orders.map((order) => {
              const cooldownRemSec = order.cooldown_until
                ? Math.max(
                    0,
                    Math.ceil(
                      (new Date(order.cooldown_until).getTime() - nowMs) / 1000
                    )
                  )
                : 0;
              const inCooldown = cooldownRemSec > 0;

              const canDeliver =
                !inCooldown &&
                order.items.every(
                  (req) =>
                    getInventoryQty(inventory, req.itemType, req.itemId) >=
                    req.quantity
                );

              const isBusy = busyOrderId === order.id;

              return (
                <View
                  key={order.id}
                  style={[
                    styles.noteCard,
                    canDeliver && styles.noteCardReady,
                  ]}
                >
                  <View style={styles.pinDot} />

                  <View style={styles.noteTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.customerName}>
                        {order.customer_name}
                      </Text>
                      <Text style={styles.orderTitle}>{order.title}</Text>
                    </View>
                    <Pressable
                      disabled={isBusy}
                      onPress={() => onTrash(order)}
                      hitSlop={8}
                      style={styles.trashBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color="#9E5A47"
                      />
                    </Pressable>
                  </View>

                  {inCooldown ? (
                    <View style={styles.cooldownBox}>
                      <Ionicons
                        name="timer-outline"
                        size={20}
                        color="#8C623E"
                      />
                      <Text style={styles.cooldownText}>
                        Pesanan baru tiba dalam {Math.floor(cooldownRemSec / 60)}m{' '}
                        {cooldownRemSec % 60}d
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.reqList}>
                        {order.items.map((req, idx) => {
                          const meta = getItemDisplayMeta(
                            req.itemType,
                            req.itemId
                          );
                          const have = getInventoryQty(
                            inventory,
                            req.itemType,
                            req.itemId
                          );
                          const enough = have >= req.quantity;
                          return (
                            <View
                              key={`${req.itemId}_${idx}`}
                              style={[
                                styles.reqChip,
                                enough ? styles.reqChipOk : styles.reqChipLack,
                              ]}
                            >
                              <Text style={styles.reqEmoji}>{meta.emoji}</Text>
                              <Text style={styles.reqName} numberOfLines={1}>
                                {meta.name}
                              </Text>
                              <Text
                                style={[
                                  styles.reqCount,
                                  enough
                                    ? styles.reqCountOk
                                    : styles.reqCountLack,
                                ]}
                              >
                                {have}/{req.quantity} {enough ? '✓' : ''}
                              </Text>
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.rewardBar}>
                        <View style={styles.rewardTags}>
                          <Text style={styles.rewardCoin}>
                            🪙 +{order.reward_coins}
                          </Text>
                          <Text style={styles.rewardXp}>
                            ⭐ +{order.reward_xp} XP
                          </Text>
                        </View>

                        <Pressable
                          disabled={!canDeliver || isBusy}
                          onPress={() => onFulfill(order)}
                          style={[
                            styles.deliverBtn,
                            (!canDeliver || isBusy) && styles.deliverBtnDisabled,
                          ]}
                        >
                          <Text style={styles.deliverBtnText}>
                            {isBusy
                              ? 'Mengirim...'
                              : canDeliver
                                ? '🚚 Kirim Truk'
                                : 'Stok Kurang'}
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 18, 10, 0.58)',
    justifyContent: 'flex-end',
  },
  boardFrame: {
    maxHeight: '86%',
    backgroundColor: '#8B5A2B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 16,
    borderTopWidth: 4,
    borderColor: '#C48B52',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIcon: {
    width: 44,
    height: 44,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFF8EB',
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#F5DEC0',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(43, 24, 12, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    gap: 12,
    paddingBottom: 20,
  },
  noteCard: {
    backgroundColor: '#FFF8E6',
    borderRadius: 18,
    padding: 14,
    borderWidth: 2,
    borderColor: '#E2C99E',
  },
  noteCardReady: {
    borderColor: '#4BA45A',
    backgroundColor: '#F9FFF6',
  },
  pinDot: {
    alignSelf: 'center',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#D9534F',
    marginTop: -6,
    marginBottom: 6,
  },
  noteTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  customerName: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#51321B',
  },
  orderTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8B6544',
  },
  trashBtn: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#F5E6CE',
  },
  cooldownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    backgroundColor: '#F4E6CD',
    borderRadius: 12,
  },
  cooldownText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#7A5434',
  },
  reqList: {
    gap: 6,
    marginBottom: 12,
  },
  reqChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 8,
  },
  reqChipOk: {
    backgroundColor: '#E8F8EC',
  },
  reqChipLack: {
    backgroundColor: '#F6ECDA',
  },
  reqEmoji: {
    fontSize: 18,
  },
  reqName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B2F1B',
  },
  reqCount: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  reqCountOk: {
    color: '#237A38',
  },
  reqCountLack: {
    color: '#B55737',
  },
  rewardBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#EAD7B7',
    paddingTop: 10,
  },
  rewardTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rewardCoin: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#B87214',
  },
  rewardXp: {
    fontSize: 13,
    fontWeight: '900',
    color: '#2F6FB0',
  },
  deliverBtn: {
    backgroundColor: '#3D9A50',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  deliverBtnDisabled: {
    backgroundColor: '#C5B69F',
  },
  deliverBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
