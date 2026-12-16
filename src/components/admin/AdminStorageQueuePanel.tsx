import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, UserCheck, Warehouse } from 'lucide-react';
import type {
  PlatformUser,
  ProductItem,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreVendor,
} from '../../types/platform';

interface AdminStorageQueuePanelProps {
  stores: StoreVendor[];
  products: ProductItem[];
  users: PlatformUser[];
  storageRequests: StorageRequest[];
  onCreateStorageRequest?: (
    storeId: string,
    payload: {
      productId: string;
      requestType: StorageRequestType;
      requestedQty: number;
      warehouseZone?: string;
      assignedToUserId?: string;
      assignedToName?: string;
      priority?: StorageRequestPriority;
      notes?: string;
    }
  ) => Promise<StorageRequest>;
  onUpdateStorageRequest?: (
    storeId: string,
    requestId: string,
    payload: {
      status?: StorageRequestStatus;
      assignedToUserId?: string;
      assignedToName?: string;
      warehouseZone?: string;
      priority?: StorageRequestPriority;
      approvedQty?: number;
      notes?: string;
    }
  ) => Promise<StorageRequest>;
  onStatusNote?: (msg: string) => void;
  onErrorNote?: (msg: string) => void;
}

const STATUS_LABELS: Record<StorageRequestStatus, string> = {
  pending: 'قيد الانتظار',
  assigned: 'معين لمسؤول',
  approved: 'معتمد',
  fulfilled: 'منفذ ومضاف للمخزون',
  rejected: 'مرفوض',
};

export const AdminStorageQueuePanel: React.FC<AdminStorageQueuePanelProps> = ({
  stores,
  products,
  users,
  storageRequests,
  onCreateStorageRequest,
  onUpdateStorageRequest,
  onStatusNote,
  onErrorNote,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | StorageRequestStatus>('all');
  const [assigneeDraftById, setAssigneeDraftById] = useState<Record<string, string>>({});
  const [zoneDraftById, setZoneDraftById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick admin create storage request
  const [newStoreId, setNewStoreId] = useState<string>(stores[0]?.id || '');
  const storeProducts = useMemo(
    () => products.filter((p) => p.storeId === newStoreId && !p.isService),
    [products, newStoreId]
  );
  const [newProductId, setNewProductId] = useState<string>(
    storeProducts[0]?.id || ''
  );
  const [newQty, setNewQty] = useState<string>('25');
  const [newZone, setNewZone] = useState<string>('المستودع المركزي - صنعاء');
  const [newAssigneeId, setNewAssigneeId] = useState<string>('');
  const [newPriority, setNewPriority] =
    useState<StorageRequestPriority>('normal');

  const assignableUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.accountStatus === 'active' &&
          (u.role === 'staff' ||
            u.role === 'merchant' ||
            u.role === 'driver' ||
            u.role === 'admin')
      ),
    [users]
  );

  const filteredRequests = useMemo(() => {
    if (filterStatus === 'all') return storageRequests;
    return storageRequests.filter((sr) => sr.status === filterStatus);
  }, [storageRequests, filterStatus]);

  const effectiveNewProdId = storeProducts.some((p) => p.id === newProductId)
    ? newProductId
    : storeProducts[0]?.id || '';

  const handleAssignOrUpdate = async (
    sr: StorageRequest,
    patch: {
      status?: StorageRequestStatus;
      assignedToUserId?: string;
      warehouseZone?: string;
    }
  ) => {
    if (!onUpdateStorageRequest) return;
    setBusyId(sr.id);
    try {
      await onUpdateStorageRequest(sr.storeId, sr.id, patch);
      onStatusNote?.(
        patch.status === 'fulfilled'
          ? `تم تنفيذ طلب التخزين لـ (${sr.productTitle}) وتحديث رصيد المخزون تلقائياً.`
          : `تم تحديث وتعيين طلب التخزين لـ (${sr.productTitle}).`
      );
    } catch (err) {
      onErrorNote?.(
        err instanceof Error ? err.message : 'تعذر تحديث طلب التخزين.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      data-testid="admin-storage-queue-panel"
      className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
      dir="rtl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-[#0E7C5B]" />
            <span>
              إدارة وتعيين طلبات التخزين والمخزون ({storageRequests.length})
            </span>
          </h3>
          <p className="text-xs text-[#4B5563] mt-0.5">
            تعيين مسؤولي التخزين والمناطق واعتماد التنفيذ لترحيل الكميات تلقائياً إلى رصيد المنتجات
          </p>
        </div>

        <select
          aria-label="تصفية طلبات التخزين"
          value={filterStatus}
          onChange={(e) =>
            setFilterStatus(e.target.value as 'all' | StorageRequestStatus)
          }
          className="px-3 py-1.5 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
        >
          <option value="all">جميع الطلبات ({storageRequests.length})</option>
          <option value="pending">قيد الانتظار</option>
          <option value="assigned">معين</option>
          <option value="approved">معتمد</option>
          <option value="fulfilled">منفذ</option>
          <option value="rejected">مرفوض</option>
        </select>
      </div>

      {/* Quick Admin Create & Assign Form */}
      {onCreateStorageRequest && stores.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newStoreId || !effectiveNewProdId) {
              onErrorNote?.('اختر المتجر والصنف المخزني أولاً.');
              return;
            }
            setBusyId('create-admin');
            try {
              await onCreateStorageRequest(newStoreId, {
                productId: effectiveNewProdId,
                requestType: 'restock',
                requestedQty: Math.max(1, Math.round(Number(newQty) || 1)),
                warehouseZone: newZone.trim() || 'المستودع المركزي',
                assignedToUserId: newAssigneeId || undefined,
                priority: newPriority,
              });
              onStatusNote?.('تم إنشاء وتعيين طلب التخزين الجديد بنجاح.');
            } catch (err) {
              onErrorNote?.(
                err instanceof Error ? err.message : 'تعذر إنشاء طلب التخزين.'
              );
            } finally {
              setBusyId(null);
            }
          }}
          className="p-3.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end"
        >
          <div>
            <label className="block font-semibold text-[#121619] mb-1">
              المتجر
            </label>
            <select
              value={newStoreId}
              onChange={(e) => {
                setNewStoreId(e.target.value);
                setNewProductId('');
              }}
              className="w-full h-9 px-2.5 bg-white border border-[#D1CEC5] rounded-lg"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#121619] mb-1">
              الصنف
            </label>
            <select
              value={effectiveNewProdId}
              onChange={(e) => setNewProductId(e.target.value)}
              className="w-full h-9 px-2.5 bg-white border border-[#D1CEC5] rounded-lg"
            >
              {storeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.stockQty ?? 0})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#121619] mb-1">
              الكمية
            </label>
            <input
              type="number"
              min={1}
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className="w-full h-9 px-2.5 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#121619] mb-1">
              المستودع / الرف
            </label>
            <input
              type="text"
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              className="w-full h-9 px-2.5 bg-white border border-[#D1CEC5] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#121619] mb-1">
              تعيين للمسؤول
            </label>
            <select
              value={newAssigneeId}
              onChange={(e) => setNewAssigneeId(e.target.value)}
              className="w-full h-9 px-2.5 bg-white border border-[#D1CEC5] rounded-lg"
            >
              <option value="">قيد الانتظار</option>
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="أولوية الطلب"
              value={newPriority}
              onChange={(e) =>
                setNewPriority(e.target.value as StorageRequestPriority)
              }
              className="h-9 px-2 bg-white border border-[#D1CEC5] rounded-lg"
            >
              <option value="normal">عادي</option>
              <option value="urgent">عاجل</option>
            </select>
            <button
              type="submit"
              disabled={busyId === 'create-admin' || !effectiveNewProdId}
              className="flex-1 h-9 px-3 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              + طلب وتعيين
            </button>
          </div>
        </form>
      )}

      {filteredRequests.length === 0 ? (
        <div className="text-xs text-[#4B5563] py-4 text-center flex items-center justify-center gap-1.5">
          <ClipboardList className="w-4 h-4 text-[#0E7C5B]" />
          <span>لا توجد طلبات تخزين في هذه التصفية حالياً.</span>
        </div>
      ) : (
        <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl overflow-hidden">
          {filteredRequests.map((sr) => {
            const currentAssignee =
              assigneeDraftById[sr.id] ?? sr.assignedToUserId ?? '';
            const currentZone =
              zoneDraftById[sr.id] ?? sr.warehouseZone ?? '';
            const canModify =
              sr.status !== 'fulfilled' && sr.status !== 'rejected';
            return (
              <div
                key={sr.id}
                data-testid={`admin-storage-req-${sr.id}`}
                className="p-3.5 bg-[#FAF9F6] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[#121619]">
                      {sr.productTitle}
                    </span>
                    <span className="text-[#0E7C5B] font-semibold">
                      ({sr.storeName})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] text-[11px] font-bold">
                      {STATUS_LABELS[sr.status] || sr.status}
                    </span>
                    {sr.priority === 'urgent' && (
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-bold">
                        عاجل
                      </span>
                    )}
                  </div>
                  <div className="text-[#4B5563] font-mono-num">
                    الكمية المطلوبة:{' '}
                    <strong className="text-[#121619]">
                      {sr.approvedQty ?? sr.requestedQty}
                    </strong>{' '}
                    · المنطقة: <strong>{sr.warehouseZone || '—'}</strong> ·
                    المعين:{' '}
                    <strong>{sr.assignedToName || 'غير معين'}</strong>
                  </div>
                </div>

                {canModify && onUpdateStorageRequest && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`تعيين مسؤول لطلب ${sr.productTitle}`}
                      value={currentAssignee}
                      onChange={(e) =>
                        setAssigneeDraftById((prev) => ({
                          ...prev,
                          [sr.id]: e.target.value,
                        }))
                      }
                      className="h-8 px-2 bg-white border border-[#D1CEC5] rounded-lg"
                    >
                      <option value="">اختر مسؤولاً...</option>
                      {assignableUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={currentZone}
                      onChange={(e) =>
                        setZoneDraftById((prev) => ({
                          ...prev,
                          [sr.id]: e.target.value,
                        }))
                      }
                      placeholder="منطقة التخزين"
                      className="h-8 px-2 w-36 bg-white border border-[#D1CEC5] rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busyId === sr.id}
                      onClick={() =>
                        handleAssignOrUpdate(sr, {
                          status: currentAssignee ? 'assigned' : 'approved',
                          assignedToUserId: currentAssignee || undefined,
                          warehouseZone: currentZone || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1 h-8 px-2.5 bg-[#121619] text-white font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>تعيين</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sr.id}
                      onClick={() =>
                        handleAssignOrUpdate(sr, {
                          status: 'fulfilled',
                          assignedToUserId: currentAssignee || undefined,
                          warehouseZone: currentZone || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1 h-8 px-3 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تنفيذ وترحيل للمخزون</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
