import { prisma } from "../config/prisma.js";
import type { ListVendorsQuery } from "../validators/vendor.validators.js";

export async function listVendors(query: ListVendorsQuery) {
  const where = query.search
    ? { name: { contains: query.search, mode: "insensitive" as const } }
    : {};

  const [vendors, total] = await Promise.all([
    prisma.vendor.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.vendor.count({ where }),
  ]);

  // Payables/overdue are derived per-vendor, not stored - computed here in
  // one extra query per page (bounded by pageSize) rather than N+1 per row.
  const vendorIds = vendors.map((v: { id: string }) => v.id);
  const invoiceAggByVendor = await prisma.invoice.groupBy({
    by: ["vendorId", "status"],
    where: { vendorId: { in: vendorIds } },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const payablesMap = new Map<string, { totalPayables: bigint; dueSoon: number; overdue: number; invoiceCount: number }>();
  for (const row of invoiceAggByVendor as { vendorId: string; status: string; _sum: { amount: bigint | null }; _count: { _all: number } }[]) {
    const entry = payablesMap.get(row.vendorId) ?? { totalPayables: 0n, dueSoon: 0, overdue: 0, invoiceCount: 0 };
    entry.invoiceCount += row._count._all;
    if (row.status !== "PAID") {
      entry.totalPayables += row._sum.amount ?? 0n;
    }
    if (row.status === "OVERDUE") entry.overdue += row._count._all;
    if (row.status === "PENDING" || row.status === "APPROVED") entry.dueSoon += row._count._all;
    payablesMap.set(row.vendorId, entry);
  }

  const items = vendors.map((v: { id: string; name: string; email: string | null; category: string | null; riskScore: number; createdAt: Date }) => {
    const p = payablesMap.get(v.id) ?? { totalPayables: 0n, dueSoon: 0, overdue: 0, invoiceCount: 0 };
    return { ...v, ...p };
  });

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

export async function getVendorById(id: string) {
  const vendor = await prisma.vendor.findUnique({
    where: { id },
    include: {
      invoices: { orderBy: { issueDate: "desc" }, take: 50 },
      vendorPayments: { orderBy: { paidAt: "desc" }, take: 50 },
    },
  });
  return vendor;
}

/**
 * Used by the AI Controller's get_vendor_liabilities tool (Phase 9): total
 * outstanding payables across all vendors, and the top concentration risk.
 */
export async function getVendorLiabilitiesSummary() {
  const [totalPayablesAgg, overdueCount, topVendors] = await Promise.all([
    prisma.invoice.aggregate({ _sum: { amount: true }, where: { status: { not: "PAID" } } }),
    prisma.invoice.count({ where: { status: "OVERDUE" } }),
    prisma.invoice.groupBy({
      by: ["vendorId"],
      where: { status: { not: "PAID" } },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
      take: 5,
    }),
  ]);

  const vendorIds = (topVendors as { vendorId: string }[]).map((t) => t.vendorId);
  const vendors = await prisma.vendor.findMany({
    where: { id: { in: vendorIds } },
    select: { id: true, name: true },
  });
  const vendorNameById = new Map(vendors.map((v: { id: string; name: string }) => [v.id, v.name]));

  return {
    totalOutstandingPayables: (totalPayablesAgg._sum.amount ?? 0n).toString(),
    overdueInvoiceCount: overdueCount,
    topExposureVendors: (topVendors as { vendorId: string; _sum: { amount: bigint | null } }[]).map((t) => ({
      vendorId: t.vendorId,
      vendorName: vendorNameById.get(t.vendorId) ?? "Unknown",
      outstanding: (t._sum.amount ?? 0n).toString(),
    })),
  };
}
