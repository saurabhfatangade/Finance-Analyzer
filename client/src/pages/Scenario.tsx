import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { formatPaise } from "@/utils/format";

interface ScenarioInputs {
  additionalPayoutRupees: number;
  refundIncreasePct: number;
  settlementDelayDays: number;
  additionalVendorPaymentsRupees: number;
  inflowChangePct: number;
}

interface ScenarioResult {
  baseline: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  scenario: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  difference: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  risk: boolean;
  threshold: string;
  recommendation: string;
}

const DEFAULT_INPUTS: ScenarioInputs = {
  additionalPayoutRupees: 0,
  refundIncreasePct: 0,
  settlementDelayDays: 0,
  additionalVendorPaymentsRupees: 0,
  inflowChangePct: 0,
};

const PRESETS: { label: string; inputs: ScenarioInputs }[] = [
  { label: "Normal", inputs: DEFAULT_INPUTS },
  {
    label: "High Refund Scenario",
    inputs: { ...DEFAULT_INPUTS, refundIncreasePct: 50 },
  },
  {
    label: "Delayed Settlement",
    inputs: { ...DEFAULT_INPUTS, settlementDelayDays: 7 },
  },
  {
    label: "High Payout Scenario",
    inputs: { ...DEFAULT_INPUTS, additionalPayoutRupees: 5_00_00_000 },
  },
  {
    label: "Worst Case",
    inputs: {
      additionalPayoutRupees: 5_00_00_000,
      refundIncreasePct: 50,
      settlementDelayDays: 7,
      additionalVendorPaymentsRupees: 2_00_00_000,
      inflowChangePct: -15,
    },
  },
];

function NumberField({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <div className="relative mt-1">
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full px-3 py-1.5 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

export default function Scenario() {
  const [inputs, setInputs] = useState<ScenarioInputs>(DEFAULT_INPUTS);
  const [activePreset, setActivePreset] = useState("Normal");

  const mutation = useMutation({
    mutationFn: async (payload: ScenarioInputs) =>
      (await apiClient.post<ScenarioResult>("/scenario/simulate", payload)).data,
  });

  function applyPreset(preset: (typeof PRESETS)[number]) {
    setActivePreset(preset.label);
    setInputs(preset.inputs);
  }

  function set<K extends keyof ScenarioInputs>(key: K, value: number) {
    setActivePreset("Custom");
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  const result = mutation.data;

  return (
    <div>
      <PageHeader
        title="Scenario Simulator"
        description="Model 'what if?' financial decisions against your current baseline."
      />

      <div className="flex flex-wrap gap-2 mb-6">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => applyPreset(p)}
            className={`text-xs border rounded-full px-3 py-1.5 ${
              activePreset === p.label
                ? "border-primary bg-primary/10 text-primary font-medium"
                : "border-border hover:bg-muted"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-lg p-5 space-y-4">
          <p className="text-sm font-medium">Scenario Inputs</p>
          <NumberField
            label="Additional Payout"
            value={inputs.additionalPayoutRupees}
            onChange={(v) => set("additionalPayoutRupees", v)}
            suffix="₹"
          />
          <NumberField
            label="Refund Increase"
            value={inputs.refundIncreasePct}
            onChange={(v) => set("refundIncreasePct", v)}
            suffix="%"
          />
          <NumberField
            label="Settlement Delay"
            value={inputs.settlementDelayDays}
            onChange={(v) => set("settlementDelayDays", v)}
            suffix="days"
          />
          <NumberField
            label="Additional Vendor Payments"
            value={inputs.additionalVendorPaymentsRupees}
            onChange={(v) => set("additionalVendorPaymentsRupees", v)}
            suffix="₹"
          />
          <NumberField
            label="Expected Inflow Change"
            value={inputs.inflowChangePct}
            onChange={(v) => set("inflowChangePct", v)}
            suffix="%"
          />

          <button
            onClick={() => mutation.mutate(inputs)}
            disabled={mutation.isPending}
            className="w-full bg-primary text-primary-foreground text-sm font-medium py-2 rounded-md hover:opacity-90 disabled:opacity-50"
          >
            {mutation.isPending ? "Simulating..." : "Run Simulation"}
          </button>

          {mutation.isError && (
            <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
              {(mutation.error as any)?.response?.data?.error?.message ?? "Simulation failed."}
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-4">Results</p>

          {!result && !mutation.isPending && (
            <p className="text-sm text-muted-foreground">
              Choose a preset or set custom inputs, then run the simulation.
            </p>
          )}

          {result && (
            <div className="space-y-4">
              <div
                className={`text-xs rounded-md px-3 py-2 border ${
                  result.risk
                    ? "bg-red-50 border-red-200 text-red-700"
                    : "bg-green-50 border-green-200 text-green-700"
                }`}
              >
                {result.recommendation}
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground border-b border-border">
                    <th className="py-2 font-medium">Horizon</th>
                    <th className="py-2 font-medium">Baseline</th>
                    <th className="py-2 font-medium">Scenario</th>
                    <th className="py-2 font-medium">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(["day1", "day3", "day7", "day30"] as const).map((horizon) => {
                    const diff = BigInt(result.difference[horizon]);
                    return (
                      <tr key={horizon}>
                        <td className="py-2 font-medium">{horizon.replace("day", "Day ")}</td>
                        <td className="py-2">{formatPaise(result.baseline[horizon])}</td>
                        <td className="py-2">{formatPaise(result.scenario[horizon])}</td>
                        <td className={`py-2 font-medium ${diff < 0n ? "text-risk-critical" : "text-risk-low"}`}>
                          {diff >= 0n ? "+" : ""}
                          {formatPaise(result.difference[horizon])}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="font-medium">
                    <td className="py-2">Minimum Projected</td>
                    <td className="py-2">{formatPaise(result.baseline.minimumProjected)}</td>
                    <td className="py-2">{formatPaise(result.scenario.minimumProjected)}</td>
                    <td className="py-2">{formatPaise(result.difference.minimumProjected)}</td>
                  </tr>
                </tbody>
              </table>

              <p className="text-xs text-muted-foreground">
                Minimum liquidity threshold: {formatPaise(result.threshold)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
