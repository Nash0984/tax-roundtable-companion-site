import { useState } from "react";
import {
  Baby,
  BookOpen,
  Briefcase,
  Calculator,
  Car,
  ClipboardCheck,
  Clock,
  Compass,
  FileSpreadsheet,
  GitBranch,
  Globe2,
  HeartPulse,
  Landmark,
  Receipt,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  PrepReferenceSubnav,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import type { RuleId, SiteShellData } from "@/lib/site-data";
import {
  AcaPaybackTool,
  ChildAccountTool,
  DependentQualifierTool,
  EducationCreditsTool,
  W4Step3Tool,
} from "./tools/credit-tools";
import {
  GigScheduleCTool,
  Schedule1AEstimator,
  SimplifiedMethodTool,
  SocialSecurityTaxTool,
  TippedOccupationsTool,
  VinDecoderTool,
} from "./tools/income-tools";
import {
  FilingStatusTreeTool,
  FreeFilingTool,
  IntakeQrSlipTool,
  QualityReviewRunnerTool,
  RefundDeadlineTool,
  SubstantialPresenceTool,
  UnbankedRefundTool,
} from "./tools/intake-tools";
import {
  BalanceDueHardshipTool,
  PostFilingFlagsTool,
  PreQueueGuardTool,
} from "./tools/hr11373-tools";
import type { ToolTab } from "./tools/shared";

type ToolCategory = "all" | "intake" | "credits" | "income" | "filing-post";

const TOOL_CATEGORIES: Array<{ id: ToolCategory; label: string }> = [
  { id: "all", label: "All tools" },
  { id: "intake", label: "Intake and scope" },
  { id: "credits", label: "Family and credits" },
  { id: "income", label: "Income and deductions" },
  { id: "filing-post", label: "E-file, hardship & IRS letters" },
];

const TOOL_TABS: Array<{
  id: ToolTab;
  label: string;
  category: Exclude<ToolCategory, "all">;
  Icon: typeof Car;
}> = [
  { id: "triage", label: "Can we prepare it?", category: "intake", Icon: Compass },
  { id: "intake-qr-slip", label: "13614-C / QR slip", category: "intake", Icon: ClipboardCheck },
  { id: "qr-runner", label: "Form 6729-C QR runner", category: "intake", Icon: ShieldCheck },
  { id: "filing-status", label: "Filing status tree", category: "intake", Icon: GitBranch },
  { id: "unbanked-refund", label: "Unbanked / Form 8888", category: "intake", Icon: Wallet },
  { id: "refund-cutoff", label: "Old refund deadline", category: "intake", Icon: Clock },
  { id: "spt", label: "1040 or 1040-NR", category: "intake", Icon: Globe2 },
  { id: "dependent", label: "Can they claim a dependent?", category: "credits", Icon: Users },
  { id: "education-credits", label: "Education credits (8863)", category: "credits", Icon: BookOpen },
  { id: "aca-payback", label: "ACA 1095-A payback", category: "credits", Icon: HeartPulse },
  { id: "w4-step3", label: "Form W-4 Step 3", category: "credits", Icon: FileSpreadsheet },
  { id: "530a", label: "Child account and $1,000", category: "credits", Icon: Baby },
  { id: "ss-tax", label: "Social Security tax", category: "income", Icon: Landmark },
  { id: "gig-schedule-c", label: "Gig / Schedule C & miles", category: "income", Icon: Receipt },
  { id: "1099r", label: "Pension tax-free part (1099-R)", category: "income", Icon: Landmark },
  { id: "obbba", label: "Tips, overtime, age 65", category: "income", Icon: Calculator },
  { id: "tipped-jobs", label: "Tipped jobs (TTOC)", category: "income", Icon: Briefcase },
  { id: "vin", label: "Car assembly check", category: "income", Icon: Car },
  {
    id: "pre-queue-guard",
    label: "Before e-filing (EFIN & 8879)",
    category: "filing-post",
    Icon: ShieldAlert,
  },
  {
    id: "balance-due-hardship",
    label: "Hardship (250% FPL) & OBR",
    category: "filing-post",
    Icon: Wallet,
  },
  {
    id: "post-filing-flags",
    label: "IRS letter dates & Tax Court",
    category: "filing-post",
    Icon: Scale,
  },
];

const TOOL_TO_RULE_ID: Partial<Record<ToolTab, RuleId>> = {
  triage: "vita_scope",
  "filing-status": "filing_status",
  "refund-cutoff": "refund_deadlines",
  spt: "spt_residency",
  dependent: "dependent_qualifier",
  "education-credits": "education_credits",
  "aca-payback": "aca_ptc",
  "w4-step3": "w4_withholding",
  "ss-tax": "social_security",
  "gig-schedule-c": "schedule_c_se",
  "1099r": "pension_1099r",
  obbba: "schedule_1a",
  "balance-due-hardship": "hardship_fpl",
  "post-filing-flags": "tax_court_post_filing",
};

function ToolsPageContent({ data }: { data: SiteShellData }) {
  const [activeTab, setActiveTab] = useState<ToolTab>(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    return TOOL_TABS.find((tab) => tab.id === param)?.id ?? "triage";
  });
  const [category, setCategory] = useState<ToolCategory>("all");

  const visibleTabs =
    category === "all" ? TOOL_TABS : TOOL_TABS.filter((tab) => tab.category === category);

  function activateTab(tab: ToolTab, { focus = false }: { focus?: boolean } = {}) {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    const button = document.getElementById(`tool-tab-${tab}`);
    if (focus) button?.focus();
    button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function selectTab(tab: ToolTab) {
    const target = TOOL_TABS.find((item) => item.id === tab);
    if (target && category !== "all" && target.category !== category) {
      setCategory("all");
    }
    activateTab(tab, { focus: true });
  }

  function selectCategory(next: ToolCategory) {
    setCategory(next);
    const nextTabs = next === "all" ? TOOL_TABS : TOOL_TABS.filter((tab) => tab.category === next);
    if (nextTabs.length > 0 && !nextTabs.some((tab) => tab.id === activeTab)) {
      activateTab(nextTabs[0].id);
    }
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const currentIndex = visibleTabs.findIndex((t) => t.id === activeTab);
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % visibleTabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = visibleTabs.length - 1;
    if (nextIndex >= 0) {
      event.preventDefault();
      activateTab(visibleTabs[nextIndex].id, { focus: true });
    }
  }

  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep reference", href: "/guides/" },
            { label: "Calculators & checks" },
          ]}
        />
        <PrepReferenceSubnav active="tools" />
        <h1>Calculators and checks</h1>
        <p className="lead">
          Quick checks for intake, return preparation, and quality review. Never enter a
          client&apos;s name, bank account number, or Social Security number. Also see the{" "}
          <Link href="/prwora/">Refundable credits check</Link>.
        </p>

        <div className="tools-category-row" role="group" aria-label="Filter calculators by category">
          {TOOL_CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              aria-pressed={category === item.id}
              onClick={() => selectCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="tools-tab-list tools-tabs"
          role="tablist"
          aria-label="Volunteer calculators and checks"
          onKeyDown={handleTabKeyDown}
        >
          {visibleTabs.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                id={`tool-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`tool-panel-${id}`}
                tabIndex={selected ? 0 : -1}
                className={`tools-tab ${selected ? "is-active" : ""}`}
                onClick={() => activateTab(id)}
              >
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>

        {(
          [
            { id: "triage", node: <FreeFilingTool data={data} /> },
            { id: "intake-qr-slip", node: <IntakeQrSlipTool data={data} /> },
            { id: "qr-runner", node: <QualityReviewRunnerTool /> },
            { id: "filing-status", node: <FilingStatusTreeTool /> },
            { id: "dependent", node: <DependentQualifierTool data={data} /> },
            { id: "education-credits", node: <EducationCreditsTool taxYear={data.activeTaxYear} /> },
            { id: "ss-tax", node: <SocialSecurityTaxTool taxYear={data.activeTaxYear} /> },
            { id: "aca-payback", node: <AcaPaybackTool taxYear={data.activeTaxYear} /> },
            { id: "gig-schedule-c", node: <GigScheduleCTool taxYear={data.activeTaxYear} /> },
            { id: "unbanked-refund", node: <UnbankedRefundTool /> },
            { id: "1099r", node: <SimplifiedMethodTool /> },
            {
              id: "obbba",
              node: (
                <Schedule1AEstimator taxYear={data.activeTaxYear} onSelectTab={selectTab} />
              ),
            },
            { id: "tipped-jobs", node: <TippedOccupationsTool /> },
            { id: "w4-step3", node: <W4Step3Tool data={data} /> },
            { id: "vin", node: <VinDecoderTool /> },
            { id: "refund-cutoff", node: <RefundDeadlineTool activeTaxYear={data.activeTaxYear} /> },
            { id: "spt", node: <SubstantialPresenceTool taxYear={data.activeTaxYear} /> },
            { id: "530a", node: <ChildAccountTool /> },
            { id: "pre-queue-guard", node: <PreQueueGuardTool /> },
            {
              id: "balance-due-hardship",
              node: <BalanceDueHardshipTool taxYear={data.activeTaxYear} />,
            },
            { id: "post-filing-flags", node: <PostFilingFlagsTool /> },
          ] as const
        ).map(({ id, node }) => (
          <div
            key={id}
            id={`tool-panel-${id}`}
            role="tabpanel"
            aria-labelledby={`tool-tab-${id}`}
            {...(activeTab !== id ? ({ hidden: "until-found" } as Record<string, unknown>) : {})}
            ref={(el) => {
              if (!el) return;
              el.onbeforematch = () => activateTab(id);
            }}
          >
            {TOOL_TO_RULE_ID[id] && (
              <div className="tool-rule-bridge" role="region" aria-label="Unified rule engine links">
                <span>
                  Connected to the unified 18-rule statutory engine and Form 1040 Household Fact
                  Graph.
                </span>
                <div className="tool-rule-bridge-links">
                  <Link href={`/assistant/?mode=simulator&rule=${TOOL_TO_RULE_ID[id]}`}>
                    Open rule proof tree
                  </Link>
                  <Link href="/assistant/?mode=simulator">Household graph</Link>
                </div>
              </div>
            )}
            {node}
          </div>
        ))}
      </div>
    </SiteShell>
  );
}

export function ToolsPage() {
  return <SiteDataGate section="guides">{(data) => <ToolsPageContent data={data} />}</SiteDataGate>;
}
