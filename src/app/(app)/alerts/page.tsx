"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  clearDismissedAlerts,
  dismissAlert,
  getDismissedAlertIds,
} from "@/lib/alert-dismiss";
import { useI18n } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ActionItem = {
  id: string;
  issueKey: string;
  source: "ALERT" | "RECOMMENDATION";
  type: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
  title: string;
  message: string;
  href?: string;
  status?: string;
  dueDate?: string | null;
  ruleVersion?: string | null;
};

type ActionCenterResponse = {
  actions: ActionItem[];
  counts: {
    total: number;
    critical: number;
    high: number;
    alerts: number;
    recommendations: number;
  };
  period: { year: number; month: number };
};

function typeLabel(type: string) {
  return type
    .replace(/^ALERT_/, "")
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
}

function priorityVariant(
  priority: ActionItem["priority"]
): "destructive" | "secondary" | "outline" {
  if (priority === "CRITICAL" || priority === "HIGH") return "destructive";
  if (priority === "MEDIUM") return "secondary";
  return "outline";
}

export default function AlertsPage() {
  const { t, intlLocale } = useI18n();
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [counts, setCounts] = useState<ActionCenterResponse["counts"] | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const { pending: updatingRec, begin: beginRec, end: endRec } =
    useSubmitLock();

  const load = useCallback(
    async (refresh = false) => {
      setLoading(true);
      try {
        const qs = refresh ? "?refresh=1" : "";
        const data = await api<ActionCenterResponse>(
          `/api/action-center${qs}`
        );
        const dismissed = getDismissedAlertIds();
        setActions(
          data.actions.filter(
            (a) => a.source !== "ALERT" || !dismissed.has(a.id)
          )
        );
        setCounts(data.counts);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("common.failed"));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    void load();
  }, [load]);

  function onDismissAlert(id: string) {
    dismissAlert(id);
    setActions((prev) => prev.filter((a) => a.id !== id));
  }

  async function onRecStatus(
    id: string,
    status: "ACCEPTED" | "DISMISSED" | "VIEWED"
  ) {
    if (updatingRec) return;
    if (!beginRec()) return;
    try {
      await api("/api/action-center", {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      });
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      endRec();
    }
  }

  function onResetDismissals() {
    clearDismissedAlerts();
    void load();
    toast.success(t("alerts.restored"));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-semibold">
            {t("alerts.title")}
          </h1>
          <p className="text-muted-foreground">{t("alerts.subtitle")}</p>
          {counts ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("alerts.countsLine", {
                total: String(counts.total),
                critical: String(counts.critical),
                alerts: String(counts.alerts),
                recommendations: String(counts.recommendations),
              })}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetDismissals}
            disabled={loading}
          >
            {t("alerts.restoreDismissed")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load(true)}
            disabled={loading}
          >
            {loading ? t("common.refreshing") : t("common.refresh")}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-1 pt-6 text-sm text-muted-foreground">
          <p>{t("alerts.helpLive")}</p>
          <p>{t("alerts.dismissHint")}</p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {actions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              {loading ? t("common.loading") : t("alerts.empty")}
            </CardContent>
          </Card>
        ) : (
          actions.map((item) => (
            <Card key={`${item.source}:${item.id}`}>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={priorityVariant(item.priority)}>
                    {item.priority === "CRITICAL"
                      ? t("dashboard.priorityCritical")
                      : item.priority === "HIGH"
                        ? t("dashboard.priorityHigh")
                        : item.priority === "MEDIUM"
                          ? t("dashboard.priorityMedium")
                            : item.priority === "LOW"
                            ? t("dashboard.priorityLow")
                            : t("alerts.priorityInfo")}
                  </Badge>
                  <Badge variant="outline">{typeLabel(item.type)}</Badge>
                  <Badge variant="outline">
                    {item.source === "ALERT"
                      ? t("alerts.sourceAlert")
                      : t("alerts.sourceRecommendation")}
                  </Badge>
                  <CardTitle className="text-lg">{item.title}</CardTitle>
                </div>
                <CardDescription>{item.message}</CardDescription>
                {item.dueDate ? (
                  <p className="text-xs text-muted-foreground">
                    {t("alerts.due", {
                      date: new Date(item.dueDate).toLocaleDateString(
                        intlLocale
                      ),
                    })}
                  </p>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {item.href ? (
                  <Link
                    href={item.href}
                    className="inline-flex h-8 items-center rounded-md border px-3 text-sm"
                  >
                    {t("alerts.open")}
                  </Link>
                ) : null}
                {item.source === "ALERT" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onDismissAlert(item.id)}
                  >
                    {t("alerts.dismiss")}
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={updatingRec}
                      onClick={() => void onRecStatus(item.id, "ACCEPTED")}
                    >
                      {t("alerts.accept")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={updatingRec}
                      onClick={() => void onRecStatus(item.id, "DISMISSED")}
                    >
                      {t("alerts.dismiss")}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
