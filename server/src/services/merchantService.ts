import { prisma } from "../config/prisma.js";
import { AppError } from "../middleware/errorHandler.js";

export async function getMerchantRiskSummary(merchantId: string) {
  const merchant = await prisma.merchant.findUnique({ where: { id: merchantId } });
  if (!merchant) throw new AppError("Merchant not found", 404);

  const [paymentCount, disputeCount, refundCount, disputeAmountAgg] = await Promise.all([
    prisma.payment.count({ where: { merchantId } }),
    prisma.dispute.count({ where: { merchantId } }),
    prisma.refund.count({ where: { merchantId } }),
    prisma.dispute.aggregate({ _sum: { amount: true }, where: { merchantId } }),
  ]);

  return {
    merchantId: merchant.id,
    name: merchant.name,
    category: merchant.category,
    riskScore: merchant.riskScore,
    paymentCount,
    disputeCount,
    refundCount,
    disputeExposure: (disputeAmountAgg._sum.amount ?? 0n).toString(),
  };
}
