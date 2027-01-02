/**
 * Safe, lawyer-readable declarative rules-as-code DSL (Catala / Blawx-inspired).
 *
 * Security invariants:
 * - Zero `eval()`, zero `new Function()`, zero dynamic code execution.
 * - Pure recursive-descent tokenizer, AST parser, and three-valued Kleene-logic
 *   evaluator (`true | false | null` where `null` represents Unknown/Missing).
 * - Strict source size limit (12 KB) and expression depth / step guards.
 * - Live `param <alias> = db.<parameter_key>` bindings resolve strictly against
 *   PostgreSQL `tax_parameters` for the requested tax year.
 */

import type { TaxParameterInputRow } from "./neurosymbolic-rules";

export type TriBool = boolean | null;
export type DslValue = number | boolean | string | null;

export interface DslTemplate {
  id: string;
  title: string;
  description: string;
  statuteSummary: string;
  source: string;
  defaultInputs: Record<string, string | number | boolean>;
}

export interface DslStepResult {
  kind: "require" | "exception" | "compute";
  label: string;
  expression: string;
  status: "pass" | "fail" | "unknown" | "applies" | "not_applicable" | "computed";
  value: string;
  citation: string;
}

export interface DslTestResult {
  name: string;
  expected: "pass" | "fail" | "unknown";
  actual: "pass" | "fail" | "unknown";
  passed: boolean;
  inputsUsed: Record<string, DslValue>;
}

export interface DslParamBinding {
  alias: string;
  parameterKey: string;
  resolved: boolean;
  valueText: string;
  valueNumeric: number | null;
  authorityCitation: string;
}

export interface DslRunResult {
  ok: boolean;
  errors: { line: number; message: string }[];
  ruleId: string;
  ruleTitle: string;
  citation: string;
  taxYear: number;
  verdict: "pass" | "fail" | "unknown";
  parametersBound: DslParamBinding[];
  missingInputs: string[];
  computed: Record<string, DslValue>;
  steps: DslStepResult[];
  tests: DslTestResult[];
  testsSummary: { passed: number; total: number };
}

const MAX_SOURCE_CHARS = 12_000;
const MAX_EVAL_STEPS = 2_000;
const MAX_AST_DEPTH = 24;

export const DSL_TEMPLATES: DslTemplate[] = [
  {
    id: "eitc_dsl",
    title: "Earned Income Tax Credit (IRC 32)",
    description: "Declarative investment cap, SSN requirement, MFS separation exception, and credit estimate.",
    statuteSummary: "26 U.S.C. 32",
    defaultInputs: {
      earned_income: 32000,
      agi: 32000,
      investment_income: 1200,
      has_valid_ssn: true,
      is_mfs: false,
      mfs_lived_apart: false,
    },
    source: `rule eitc_2_children "EITC Eligibility and Estimate (2 Qualifying Children)" cite "26 U.S.C. 32; IRS Pub. 596"
param max_credit = db.eitc_max_2_children
param income_limit = db.eitc_income_limit_2_children
param invest_cap = db.eitc_investment_income_limit

input earned_income: number
input agi: number
input investment_income: number
input has_valid_ssn: boolean
input is_mfs: boolean
input mfs_lived_apart: boolean

let phase_in_credit = min(max_credit, earned_income * 0.40)
let phase_out_start = income_limit - (max_credit / 0.2106)
let phase_out_base = max(earned_income, agi)
let phase_out_credit = if phase_out_base > phase_out_start then max(0, max_credit - (phase_out_base - phase_out_start) * 0.2106) else max_credit

require has_valid_ssn == true message "Work-valid SSN is required under IRC 32(m)."
require investment_income <= invest_cap message "Investment income must not exceed annual DB cap."
require earned_income > 0 and earned_income < income_limit and agi < income_limit message "Earned income and AGI must be below completed income limit."
require not is_mfs message "Married Filing Separately generally bars EITC."

exception mfs_separated when is_mfs == true and mfs_lived_apart == true override "IRC 32(d) allows EITC if spouses lived apart the last 6 months and qualifying child rules are met." cite "26 U.S.C. 32(d)"

compute estimated_eitc = round(min(phase_in_credit, phase_out_credit))

test "Standard eligible family" given { earned_income: 32000, agi: 32000, investment_income: 500, has_valid_ssn: true, is_mfs: false, mfs_lived_apart: false } expect pass
test "Over investment income cap" given { earned_income: 28000, agi: 28000, investment_income: 25000, has_valid_ssn: true, is_mfs: false, mfs_lived_apart: false } expect fail
test "Missing SSN stays unknown" given { earned_income: 28000, agi: 28000, investment_income: 500, is_mfs: false, mfs_lived_apart: false } expect unknown`,
  },
  {
    id: "social_security_dsl",
    title: "Taxable Social Security (IRC 86)",
    description: "Three-tier Pub. 915 provisional income formula using live base and upper DB thresholds.",
    statuteSummary: "26 U.S.C. 86; Pub. 915",
    defaultInputs: {
      ss_benefits: 24000,
      other_income: 28000,
      tax_exempt_interest: 0,
      mfs_lived_together: false,
    },
    source: `rule ss_taxability_single "Taxable Social Security Benefits (Single / HoH)" cite "26 U.S.C. 86; IRS Pub. 915"
param base_limit = db.social_security_base_single
param upper_limit = db.social_security_upper_single

input ss_benefits: number
input other_income: number
input tax_exempt_interest: number
input mfs_lived_together: boolean

let half_ss = ss_benefits * 0.5
let provisional = other_income + tax_exempt_interest + half_ss
let tier_50 = min(half_ss, max(0, provisional - base_limit) * 0.5)
let tier_85 = min(ss_benefits * 0.85, min(half_ss, (upper_limit - base_limit) * 0.5) + max(0, provisional - upper_limit) * 0.85)

require ss_benefits > 0 message "Social Security benefits must be positive to compute taxable portion."
require not mfs_lived_together message "MFS spouses who lived together use a $0 base amount (up to 85% taxable)."

exception mfs_zero_base when mfs_lived_together == true override "Up to 85% of benefits taxable from the first dollar." cite "26 U.S.C. 86(c)(1)(C)"

compute provisional_income = round(provisional)
compute taxable_benefits = if mfs_lived_together == true then round(min(ss_benefits * 0.85, provisional * 0.85)) else if provisional <= base_limit then 0 else if provisional <= upper_limit then round(tier_50) else round(tier_85)

test "Below base threshold" given { ss_benefits: 20000, other_income: 10000, tax_exempt_interest: 0, mfs_lived_together: false } expect pass
test "MFS lived together triggers exception" given { ss_benefits: 20000, other_income: 10000, tax_exempt_interest: 0, mfs_lived_together: true } expect fail`,
  },
  {
    id: "vita_scope_dsl",
    title: "VITA Scope & Schedule C Gate",
    description: "Income guideline check with TCE age 60+ exception and Schedule C expense ceiling.",
    statuteSummary: "IRS Pub. 4012 Tab D",
    defaultInputs: {
      agi: 48000,
      schedule_c_expenses: 9500,
      has_net_loss: false,
      age: 42,
    },
    source: `rule vita_intake_scope "VITA / TCE Intake Scope Gate" cite "IRS Pub. 4012 Tab D"
param vita_limit = db.vita_general_income_guideline
param expense_limit = db.vita_schedule_c_expense_limit

input agi: number
input schedule_c_expenses: number
input has_net_loss: boolean
input age: number

require agi <= vita_limit message "AGI must be at or below the annual VITA income guideline."
require schedule_c_expenses <= expense_limit message "Schedule C expenses must not exceed VITA limit."
require not has_net_loss message "Returns with a Schedule C net loss are out of VITA scope."

exception tce_senior when age >= 60 and not has_net_loss and schedule_c_expenses <= expense_limit override "Taxpayer age 60+ qualifies for TCE regardless of VITA income guideline." cite "IRS VITA/TCE overview"

compute excess_over_vita = max(0, agi - vita_limit)

test "In-scope gig return" given { agi: 45000, schedule_c_expenses: 12000, has_net_loss: false, age: 35 } expect pass
test "Out-of-scope net loss" given { agi: 30000, schedule_c_expenses: 15000, has_net_loss: true, age: 40 } expect fail
test "Unknown expenses stays unknown" given { agi: 45000, has_net_loss: false, age: 35 } expect unknown`,
  },
  {
    id: "ctc_dsl",
    title: "Child Tax Credit Phaseout (IRC 24)",
    description: "Phaseout reduction of $50 per $1,000 over DB threshold plus work-valid SSN check.",
    statuteSummary: "26 U.S.C. 24",
    defaultInputs: {
      qualifying_children: 2,
      magi: 120000,
      child_has_work_ssn: true,
      is_joint: false,
    },
    source: `rule ctc_phaseout "Child Tax Credit Eligibility and Phaseout" cite "26 U.S.C. 24; Form 1040 Sch. 8812"
param ctc_per_child = db.child_tax_credit_max
param phase_single = db.child_tax_credit_phaseout_single
param phase_joint = db.child_tax_credit_phaseout_joint

input qualifying_children: number
input magi: number
input child_has_work_ssn: boolean
input is_joint: boolean

let phase_start = if is_joint == true then phase_joint else phase_single
let gross_credit = qualifying_children * ctc_per_child
let excess = max(0, magi - phase_start)
let reduction = min(gross_credit, round((excess + 999) / 1000 - 0.499) * 50)

require qualifying_children > 0 message "At least one qualifying child under age 17 is required."
require child_has_work_ssn == true message "Each CTC child must have a work-valid SSN."
require gross_credit > reduction message "Credit must not be completely phased out."

compute net_ctc_before_tax_cap = max(0, gross_credit - reduction)

test "Two children under phaseout" given { qualifying_children: 2, magi: 85000, child_has_work_ssn: true, is_joint: false } expect pass
test "Missing child SSN" given { qualifying_children: 2, magi: 85000, child_has_work_ssn: false, is_joint: false } expect fail`,
  },
  {
    id: "schedule_1a_dsl",
    title: "Schedule 1-A Deductions (P.L. 119-21)",
    description: "Combined caps and phaseouts for qualified tips, overtime, car loan interest, and senior bonus.",
    statuteSummary: "P.L. 119-21; Form 1040 Sch. 1-A",
    defaultInputs: {
      qualified_tips: 8000,
      qualified_overtime: 6000,
      car_loan_interest: 3200,
      is_senior_65_plus: true,
      magi: 68000,
      is_mfs: false,
    },
    source: `rule schedule_1a_total "Schedule 1-A Combined Deduction Check" cite "P.L. 119-21; Form 1040 Schedule 1-A"
param tips_cap = db.schedule_1a_tips_max
param ot_cap = db.schedule_1a_overtime_max
param car_cap = db.schedule_1a_car_loan_interest_max
param senior_cap = db.schedule_1a_senior_max

input qualified_tips: number
input qualified_overtime: number
input car_loan_interest: number
input is_senior_65_plus: boolean
input magi: number
input is_mfs: boolean

let tips_ded = min(max(0, qualified_tips), tips_cap)
let ot_ded = min(max(0, qualified_overtime), ot_cap)
let car_ded = min(max(0, car_loan_interest), car_cap)
let senior_ded = if is_senior_65_plus == true then senior_cap else 0

require not is_mfs message "Married Filing Separately generally cannot claim Schedule 1-A deductions."
require magi < 250000 message "MAGI must stay below full phaseout ceiling for single filers."

compute estimated_schedule_1a = round(tips_ded + ot_ded + car_ded + senior_ded)

test "Eligible single senior with tips and overtime" given { qualified_tips: 8000, qualified_overtime: 6000, car_loan_interest: 2000, is_senior_65_plus: true, magi: 68000, is_mfs: false } expect pass
test "Blocked for MFS" given { qualified_tips: 8000, qualified_overtime: 0, car_loan_interest: 0, is_senior_65_plus: false, magi: 40000, is_mfs: true } expect fail`,
  },
  {
    id: "education_aotc_dsl",
    title: "Education Credits (AOTC, IRC 25A)",
    description: "First $2,000 at 100% plus next $2,000 at 25% with 40% refundable cap and work-valid SSN check.",
    statuteSummary: "26 U.S.C. 25A; Form 8863",
    defaultInputs: {
      qualified_expenses: 4500,
      has_work_ssn: true,
      is_mfs: false,
      in_first_four_years: true,
      magi: 55000,
    },
    source: `rule aotc_eligibility "American Opportunity Tax Credit (Form 8863)" cite "26 U.S.C. 25A; IRS Pub. 970"
param aotc_max = db.american_opportunity_credit_max
param refundable_cap = db.american_opportunity_refundable_max

input qualified_expenses: number
input has_work_ssn: boolean
input is_mfs: boolean
input in_first_four_years: boolean
input magi: number

let first_tier = min(2000, max(0, qualified_expenses))
let second_tier = min(2000, max(0, qualified_expenses - 2000)) * 0.25
let gross_aotc = min(aotc_max, first_tier + second_tier)

require not is_mfs message "Married Filing Separately cannot claim AOTC or LLC."
require has_work_ssn == true message "Work-valid SSN required for TY 2026+ AOTC claims."
require in_first_four_years == true message "AOTC applies only to first 4 years of postsecondary study."
require magi < 90000 message "Single MAGI must be below $90,000 phaseout end."

compute estimated_aotc = round(gross_aotc)
compute refundable_portion = round(min(refundable_cap, gross_aotc * 0.4))

test "Eligible undergraduate with $4,500 expenses" given { qualified_expenses: 4500, has_work_ssn: true, is_mfs: false, in_first_four_years: true, magi: 55000 } expect pass
test "Blocked without work SSN" given { qualified_expenses: 4500, has_work_ssn: false, is_mfs: false, in_first_four_years: true, magi: 55000 } expect fail`,
  },
];

type TokenKind =
  | "ident"
  | "number"
  | "string"
  | "op"
  | "punct"
  | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

function tokenizeExpr(expr: string, line: number): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let str = "";
      while (j < expr.length && expr[j] !== '"') {
        str += expr[j];
        j += 1;
      }
      if (j >= expr.length) {
        throw new DslSyntaxError(line, "Unterminated string literal.");
      }
      tokens.push({ kind: "string", value: str, line });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[0-9.]/.test(expr[j]!)) j += 1;
      tokens.push({ kind: "number", value: expr.slice(i, j), line });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[a-zA-Z0-9_]/.test(expr[j]!)) j += 1;
      tokens.push({ kind: "ident", value: expr.slice(i, j), line });
      i = j;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (two === "==" || two === "!=" || two === "<=" || two === ">=") {
      tokens.push({ kind: "op", value: two, line });
      i += 2;
      continue;
    }
    if ("+-*/<>".includes(ch)) {
      tokens.push({ kind: "op", value: ch, line });
      i += 1;
      continue;
    }
    if ("(),.".includes(ch)) {
      tokens.push({ kind: "punct", value: ch, line });
      i += 1;
      continue;
    }
    throw new DslSyntaxError(line, `Unexpected character '${ch}'.`);
  }
  tokens.push({ kind: "eof", value: "", line });
  return tokens;
}

class DslSyntaxError extends Error {
  constructor(
    public line: number,
    message: string,
  ) {
    super(message);
  }
}

type ExprNode =
  | { type: "lit"; value: DslValue }
  | { type: "var"; name: string }
  | { type: "unary"; op: "not" | "-"; arg: ExprNode }
  | { type: "binary"; op: string; left: ExprNode; right: ExprNode }
  | { type: "if"; cond: ExprNode; thenExpr: ExprNode; elseExpr: ExprNode }
  | { type: "call"; name: string; args: ExprNode[] };

class ExprParser {
  private pos = 0;
  constructor(
    private tokens: Token[],
    private line: number,
  ) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { kind: "eof", value: "", line: this.line };
  }

  private consume(): Token {
    const tok = this.peek();
    this.pos += 1;
    return tok;
  }

  parse(): ExprNode {
    const node = this.parseIf(0);
    if (this.peek().kind !== "eof") {
      throw new DslSyntaxError(this.line, `Unexpected token '${this.peek().value}'.`);
    }
    return node;
  }

  private checkDepth(depth: number) {
    if (depth > MAX_AST_DEPTH) {
      throw new DslSyntaxError(this.line, "Expression nesting is too deep.");
    }
  }

  private parseIf(depth: number): ExprNode {
    this.checkDepth(depth);
    if (this.peek().kind === "ident" && this.peek().value === "if") {
      this.consume();
      const cond = this.parseOr(depth + 1);
      if (this.peek().kind !== "ident" || this.peek().value !== "then") {
        throw new DslSyntaxError(this.line, "Expected 'then' in if-expression.");
      }
      this.consume();
      const thenExpr = this.parseIf(depth + 1);
      if (this.peek().kind !== "ident" || this.peek().value !== "else") {
        throw new DslSyntaxError(this.line, "Expected 'else' in if-expression.");
      }
      this.consume();
      const elseExpr = this.parseIf(depth + 1);
      return { type: "if", cond, thenExpr, elseExpr };
    }
    return this.parseOr(depth);
  }

  private parseOr(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseAnd(depth);
    while (this.peek().kind === "ident" && this.peek().value === "or") {
      this.consume();
      const right = this.parseAnd(depth);
      left = { type: "binary", op: "or", left, right };
    }
    return left;
  }

  private parseAnd(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseNot(depth);
    while (this.peek().kind === "ident" && this.peek().value === "and") {
      this.consume();
      const right = this.parseNot(depth);
      left = { type: "binary", op: "and", left, right };
    }
    return left;
  }

  private parseNot(depth: number): ExprNode {
    this.checkDepth(depth);
    if (this.peek().kind === "ident" && this.peek().value === "not") {
      this.consume();
      return { type: "unary", op: "not", arg: this.parseNot(depth + 1) };
    }
    return this.parseCmp(depth);
  }

  private parseCmp(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseAdd(depth);
    while (
      this.peek().kind === "op" &&
      ["==", "!=", "<", "<=", ">", ">="].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseAdd(depth);
      left = { type: "binary", op, left, right };
    }
    return left;
  }

  private parseAdd(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseMul(depth);
    while (this.peek().kind === "op" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value;
      const right = this.parseMul(depth);
      left = { type: "binary", op, left, right };
    }
    return left;
  }

  private parseMul(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseUnary(depth);
    while (this.peek().kind === "op" && (this.peek().value === "*" || this.peek().value === "/")) {
      const op = this.consume().value;
      const right = this.parseUnary(depth);
      left = { type: "binary", op, left, right };
    }
    return left;
  }

  private parseUnary(depth: number): ExprNode {
    this.checkDepth(depth);
    if (this.peek().kind === "op" && this.peek().value === "-") {
      this.consume();
      return { type: "unary", op: "-", arg: this.parseUnary(depth + 1) };
    }
    return this.parsePrimary(depth);
  }

  private parsePrimary(depth: number): ExprNode {
    this.checkDepth(depth);
    const tok = this.peek();
    if (tok.kind === "number") {
      this.consume();
      const num = Number(tok.value);
      if (!Number.isFinite(num)) throw new DslSyntaxError(this.line, `Invalid number '${tok.value}'.`);
      return { type: "lit", value: num };
    }
    if (tok.kind === "string") {
      this.consume();
      return { type: "lit", value: tok.value };
    }
    if (tok.kind === "punct" && tok.value === "(") {
      this.consume();
      const inner = this.parseIf(depth + 1);
      if (this.peek().kind !== "punct" || this.peek().value !== ")") {
        throw new DslSyntaxError(this.line, "Expected closing ')'.");
      }
      this.consume();
      return inner;
    }
    if (tok.kind === "ident") {
      this.consume();
      if (tok.value === "true") return { type: "lit", value: true };
      if (tok.value === "false") return { type: "lit", value: false };
      if (tok.value === "unknown" || tok.value === "null") return { type: "lit", value: null };
      if (this.peek().kind === "punct" && this.peek().value === "(") {
        this.consume();
        const args: ExprNode[] = [];
        if (!(this.peek().kind === "punct" && this.peek().value === ")")) {
          args.push(this.parseIf(depth + 1));
          while (this.peek().kind === "punct" && this.peek().value === ",") {
            this.consume();
            args.push(this.parseIf(depth + 1));
          }
        }
        if (this.peek().kind !== "punct" || this.peek().value !== ")") {
          throw new DslSyntaxError(this.line, `Expected ')' after arguments to '${tok.value}'.`);
        }
        this.consume();
        return { type: "call", name: tok.value, args };
      }
      return { type: "var", name: tok.value };
    }
    throw new DslSyntaxError(this.line, `Unexpected token '${tok.value || "end of line"}'.`);
  }
}

interface ParsedRule {
  ruleId: string;
  ruleTitle: string;
  citation: string;
  params: { alias: string; parameterKey: string; line: number }[];
  inputs: { name: string; valueType: string; line: number }[];
  lets: { name: string; exprText: string; ast: ExprNode; line: number }[];
  requires: { exprText: string; ast: ExprNode; message: string; line: number }[];
  exceptions: { id: string; exprText: string; ast: ExprNode; override: string; citation: string; line: number }[];
  computes: { name: string; exprText: string; ast: ExprNode; line: number }[];
  tests: { name: string; inputs: Record<string, DslValue>; expected: "pass" | "fail" | "unknown"; line: number }[];
}

function parseProgram(source: string): { parsed?: ParsedRule; errors: { line: number; message: string }[] } {
  if (source.length > MAX_SOURCE_CHARS) {
    return { errors: [{ line: 1, message: `Rule source exceeds ${MAX_SOURCE_CHARS} character limit.` }] };
  }

  const parsed: ParsedRule = {
    ruleId: "custom_rule",
    ruleTitle: "Custom Declarative Rule",
    citation: "Custom policy specification",
    params: [],
    inputs: [],
    lets: [],
    requires: [],
    exceptions: [],
    computes: [],
    tests: [],
  };
  const errors: { line: number; message: string }[] = [];

  const lines = source.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNo = idx + 1;
    const raw = lines[idx]!.trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("//")) continue;

    try {
      let m: RegExpMatchArray | null;
      if ((m = raw.match(/^rule\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+"([^"]+)"(?:\s+cite\s+"([^"]*)")?$/))) {
        parsed.ruleId = m[1]!;
        parsed.ruleTitle = m[2]!;
        parsed.citation = m[3] || parsed.citation;
      } else if ((m = raw.match(/^param\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*db\.([a-zA-Z0-9_]+)$/))) {
        parsed.params.push({ alias: m[1]!, parameterKey: m[2]!, line: lineNo });
      } else if ((m = raw.match(/^input\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(number|boolean|text)$/))) {
        parsed.inputs.push({ name: m[1]!, valueType: m[2]!, line: lineNo });
      } else if ((m = raw.match(/^let\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/))) {
        const exprText = m[2]!.trim();
        const ast = new ExprParser(tokenizeExpr(exprText, lineNo), lineNo).parse();
        parsed.lets.push({ name: m[1]!, exprText, ast, line: lineNo });
      } else if ((m = raw.match(/^require\s+(.+?)\s+message\s+"([^"]+)"$/))) {
        const exprText = m[1]!.trim();
        const ast = new ExprParser(tokenizeExpr(exprText, lineNo), lineNo).parse();
        parsed.requires.push({ exprText, ast, message: m[2]!, line: lineNo });
      } else if ((m = raw.match(/^exception\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+when\s+(.+?)\s+override\s+"([^"]+)"(?:\s+cite\s+"([^"]*)")?$/))) {
        const exprText = m[2]!.trim();
        const ast = new ExprParser(tokenizeExpr(exprText, lineNo), lineNo).parse();
        parsed.exceptions.push({
          id: m[1]!,
          exprText,
          ast,
          override: m[3]!,
          citation: m[4] || parsed.citation,
          line: lineNo,
        });
      } else if ((m = raw.match(/^compute\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/))) {
        const exprText = m[2]!.trim();
        const ast = new ExprParser(tokenizeExpr(exprText, lineNo), lineNo).parse();
        parsed.computes.push({ name: m[1]!, exprText, ast, line: lineNo });
      } else if ((m = raw.match(/^test\s+"([^"]+)"\s+given\s+\{([^}]*)\}\s+expect\s+(pass|fail|unknown)$/))) {
        const testInputs: Record<string, DslValue> = {};
        const body = m[2]!.trim();
        if (body.length > 0) {
          for (const pair of body.split(",")) {
            const pm = pair.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.+)$/);
            if (!pm) {
              throw new DslSyntaxError(lineNo, `Invalid test input entry '${pair.trim()}'.`);
            }
            const valRaw = pm[2]!.trim();
            if (valRaw === "true") testInputs[pm[1]!] = true;
            else if (valRaw === "false") testInputs[pm[1]!] = false;
            else if (valRaw === "null" || valRaw === "unknown") testInputs[pm[1]!] = null;
            else if (/^"[^"]*"$/.test(valRaw)) testInputs[pm[1]!] = valRaw.slice(1, -1);
            else if (/^-?\d+(?:\.\d+)?$/.test(valRaw)) testInputs[pm[1]!] = Number(valRaw);
            else throw new DslSyntaxError(lineNo, `Invalid test value '${valRaw}'.`);
          }
        }
        parsed.tests.push({
          name: m[1]!,
          inputs: testInputs,
          expected: m[3] as "pass" | "fail" | "unknown",
          line: lineNo,
        });
      } else {
        errors.push({ line: lineNo, message: `Unrecognized DSL statement: '${raw.slice(0, 60)}'.` });
      }
    } catch (err) {
      if (err instanceof DslSyntaxError) {
        errors.push({ line: err.line, message: err.message });
      } else {
        errors.push({ line: lineNo, message: "Could not parse statement." });
      }
    }
  }

  return errors.length > 0 ? { errors } : { parsed, errors: [] };
}

function evalExpr(
  node: ExprNode,
  env: Map<string, DslValue>,
  counter: { steps: number },
  missing: Set<string>,
): DslValue {
  counter.steps += 1;
  if (counter.steps > MAX_EVAL_STEPS) {
    throw new Error("Rule evaluation exceeded maximum step budget.");
  }

  switch (node.type) {
    case "lit":
      return node.value;
    case "var": {
      if (!env.has(node.name)) {
        missing.add(node.name);
        return null;
      }
      const val = env.get(node.name) ?? null;
      if (val === null) missing.add(node.name);
      return val;
    }
    case "unary": {
      const v = evalExpr(node.arg, env, counter, missing);
      if (v === null) return null;
      if (node.op === "not") return !Boolean(v);
      return typeof v === "number" ? -v : null;
    }
    case "if": {
      const c = evalExpr(node.cond, env, counter, missing);
      if (c === null) return null;
      return c ? evalExpr(node.thenExpr, env, counter, missing) : evalExpr(node.elseExpr, env, counter, missing);
    }
    case "call": {
      if (node.name === "is_known" && node.args.length === 1) {
        const localMissing = new Set<string>();
        const val = evalExpr(node.args[0]!, env, counter, localMissing);
        return val !== null;
      }
      const args = node.args.map((a) => evalExpr(a, env, counter, missing));
      if (args.some((a) => a === null || typeof a !== "number")) return null;
      const nums = args as number[];
      if (node.name === "min") return Math.min(...nums);
      if (node.name === "max") return Math.max(...nums);
      if (node.name === "round" && nums.length === 1) return Math.round(nums[0]!);
      if (node.name === "clamp" && nums.length === 3) {
        return Math.min(nums[2]!, Math.max(nums[1]!, nums[0]!));
      }
      return null;
    }
    case "binary": {
      if (node.op === "and") {
        const l = evalExpr(node.left, env, counter, missing);
        if (l === false) return false;
        const r = evalExpr(node.right, env, counter, missing);
        if (r === false) return false;
        return l === true && r === true ? true : null;
      }
      if (node.op === "or") {
        const l = evalExpr(node.left, env, counter, missing);
        if (l === true) return true;
        const r = evalExpr(node.right, env, counter, missing);
        if (r === true) return true;
        return l === false && r === false ? false : null;
      }
      const l = evalExpr(node.left, env, counter, missing);
      const r = evalExpr(node.right, env, counter, missing);
      if (l === null || r === null) return null;
      if (node.op === "==") return l === r;
      if (node.op === "!=") return l !== r;
      if (typeof l !== "number" || typeof r !== "number") return null;
      if (node.op === "+") return l + r;
      if (node.op === "-") return l - r;
      if (node.op === "*") return l * r;
      if (node.op === "/") return r === 0 ? null : l / r;
      if (node.op === "<") return l < r;
      if (node.op === "<=") return l <= r;
      if (node.op === ">") return l > r;
      if (node.op === ">=") return l >= r;
      return null;
    }
  }
}

function evaluateParsedOnce(
  parsed: ParsedRule,
  paramEnv: Map<string, DslValue>,
  inputs: Record<string, DslValue>,
): {
  verdict: "pass" | "fail" | "unknown";
  computed: Record<string, DslValue>;
  steps: DslStepResult[];
  missingInputs: string[];
} {
  const env = new Map<string, DslValue>(paramEnv);
  const declaredInputs = new Set(parsed.inputs.map((i) => i.name));
  const missingSet = new Set<string>();
  const counter = { steps: 0 };

  for (const inp of parsed.inputs) {
    const raw = inputs[inp.name];
    if (raw === undefined || raw === null || raw === "") {
      env.set(inp.name, null);
      missingSet.add(inp.name);
    } else if (inp.valueType === "number") {
      const n = Number(raw);
      env.set(inp.name, Number.isFinite(n) ? n : null);
    } else if (inp.valueType === "boolean") {
      env.set(inp.name, raw === true || raw === "true" ? true : raw === false || raw === "false" ? false : null);
    } else {
      env.set(inp.name, String(raw));
    }
  }

  for (const l of parsed.lets) {
    const localMissing = new Set<string>();
    const val = evalExpr(l.ast, env, counter, localMissing);
    env.set(l.name, val);
  }

  const steps: DslStepResult[] = [];
  let hasFail = false;
  let hasUnknown = false;

  for (const req of parsed.requires) {
    const localMissing = new Set<string>();
    const res = evalExpr(req.ast, env, counter, localMissing);
    for (const m of localMissing) {
      if (declaredInputs.has(m)) missingSet.add(m);
    }
    const status = res === true ? "pass" : res === false ? "fail" : "unknown";
    if (status === "fail") hasFail = true;
    if (status === "unknown") hasUnknown = true;
    steps.push({
      kind: "require",
      label: req.message,
      expression: req.exprText,
      status,
      value: status.toUpperCase(),
      citation: parsed.citation,
    });
  }

  for (const ex of parsed.exceptions) {
    const localMissing = new Set<string>();
    const res = evalExpr(ex.ast, env, counter, localMissing);
    const status = res === true ? "applies" : res === false ? "not_applicable" : "unknown";
    steps.push({
      kind: "exception",
      label: ex.override,
      expression: ex.exprText,
      status,
      value: status === "applies" ? "APPLIES" : status === "not_applicable" ? "NOT TRIGGERED" : "CHECK NEEDED",
      citation: ex.citation,
    });
  }

  const computed: Record<string, DslValue> = {};
  for (const c of parsed.computes) {
    const localMissing = new Set<string>();
    const res = evalExpr(c.ast, env, counter, localMissing);
    computed[c.name] = res;
    env.set(c.name, res);
    steps.push({
      kind: "compute",
      label: c.name,
      expression: c.exprText,
      status: res === null ? "unknown" : "computed",
      value: res === null ? "Unknown" : String(res),
      citation: parsed.citation,
    });
  }

  const verdict: "pass" | "fail" | "unknown" = hasFail ? "fail" : hasUnknown ? "unknown" : "pass";
  return {
    verdict,
    computed,
    steps,
    missingInputs: [...missingSet],
  };
}

export function runDeclarativeDsl(
  source: string,
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  inputs: Record<string, DslValue> = {},
): DslRunResult {
  const { parsed, errors } = parseProgram(source);
  if (!parsed || errors.length > 0) {
    return {
      ok: false,
      errors,
      ruleId: "invalid",
      ruleTitle: "Syntax error",
      citation: "",
      taxYear,
      verdict: "unknown",
      parametersBound: [],
      missingInputs: [],
      computed: {},
      steps: [],
      tests: [],
      testsSummary: { passed: 0, total: 0 },
    };
  }

  const paramEnv = new Map<string, DslValue>();
  const parametersBound: DslParamBinding[] = [];
  for (const p of parsed.params) {
    const match =
      params.find((row) => row.parameterKey === p.parameterKey && row.taxYear === taxYear) ??
      params
        .filter((row) => row.parameterKey === p.parameterKey && row.taxYear <= taxYear)
        .sort((a, b) => b.taxYear - a.taxYear)[0];
    if (match && match.valueNumeric !== null) {
      paramEnv.set(p.alias, match.valueNumeric);
      parametersBound.push({
        alias: p.alias,
        parameterKey: p.parameterKey,
        resolved: true,
        valueText: match.valueText,
        valueNumeric: match.valueNumeric,
        authorityCitation: match.authorityCitation,
      });
    } else {
      paramEnv.set(p.alias, null);
      parametersBound.push({
        alias: p.alias,
        parameterKey: p.parameterKey,
        resolved: false,
        valueText: "Not found in DB",
        valueNumeric: null,
        authorityCitation: "Unbound",
      });
    }
  }

  let runResult;
  try {
    runResult = evaluateParsedOnce(parsed, paramEnv, inputs);
  } catch (err) {
    return {
      ok: false,
      errors: [{ line: 1, message: err instanceof Error ? err.message : "Evaluation error." }],
      ruleId: parsed.ruleId,
      ruleTitle: parsed.ruleTitle,
      citation: parsed.citation,
      taxYear,
      verdict: "unknown",
      parametersBound,
      missingInputs: [],
      computed: {},
      steps: [],
      tests: [],
      testsSummary: { passed: 0, total: 0 },
    };
  }

  const tests: DslTestResult[] = [];
  for (const t of parsed.tests) {
    try {
      const tr = evaluateParsedOnce(parsed, paramEnv, t.inputs);
      tests.push({
        name: t.name,
        expected: t.expected,
        actual: tr.verdict,
        passed: tr.verdict === t.expected,
        inputsUsed: t.inputs,
      });
    } catch {
      tests.push({
        name: t.name,
        expected: t.expected,
        actual: "unknown",
        passed: false,
        inputsUsed: t.inputs,
      });
    }
  }

  return {
    ok: true,
    errors: [],
    ruleId: parsed.ruleId,
    ruleTitle: parsed.ruleTitle,
    citation: parsed.citation,
    taxYear,
    verdict: runResult.verdict,
    parametersBound,
    missingInputs: runResult.missingInputs,
    computed: runResult.computed,
    steps: runResult.steps,
    tests,
    testsSummary: {
      passed: tests.filter((t) => t.passed).length,
      total: tests.length,
    },
  };
}
