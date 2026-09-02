import { prisma } from "../config/prisma.js";
import type { ListInvoicesQuery } from "../validators/invoice.validators.js";

export async function listInvoices(query: ListInvoicesQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.vendorId ? { vendorId: query.vendorId } : {}),
    ...(query.duplicatesOnly ? { duplicateOfId: { not: null } } : {}),
    ...(query.search
      ? {
          OR: [
            { invoiceNumber: { contains: query.search, mode: "insensitive" as const } },
            { vendor: { name: { contains: query.search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: { vendor: { select: { id: true, name: true } } },
      orderBy: { issueDate: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.invoice.count({ where }),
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

export async function getInvoiceById(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      vendor: true,
      duplicateOf: true,
      duplicatesOfMe: true,
      vendorPayments: true,
    },
  });
}
