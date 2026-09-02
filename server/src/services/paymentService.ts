import { prisma } from "../config/prisma.js";
import { rupeesToPaise } from "../financial-engine/normalize.js";
import { buildDateRangeFilter } from "../validators/common.js";
import type { ListPaymentsQuery } from "../validators/payment.validators.js";

export async function listPayments(query: ListPaymentsQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.method ? { method: query.method } : {}),
    ...(query.merchantId ? { merchantId: query.merchantId } : {}),
    ...buildDateRangeFilter("createdAt", query.from, query.to),
    ...(query.minAmountRupees !== undefined || query.maxAmountRupees !== undefined
      ? {
          amount: {
            ...(query.minAmountRupees !== undefined
              ? { gte: rupeesToPaise(query.minAmountRupees) }
              : {}),
            ...(query.maxAmountRupees !== undefined
              ? { lte: rupeesToPaise(query.maxAmountRupees) }
              : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { id: { contains: query.search, mode: "insensitive" as const } },
            { razorpayPaymentId: { contains: query.search, mode: "insensitive" as const } },
            { merchant: { name: { contains: query.search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: { merchant: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getPaymentById(id: string) {
  return prisma.payment.findUnique({
    where: { id },
    include: {
      merchant: { select: { id: true, name: true, category: true, riskScore: true } },
      refunds: { orderBy: { createdAt: "desc" } },
      disputes: { orderBy: { createdAt: "desc" } },
      settlementItems: { include: { settlement: true } },
    },
  });
}
