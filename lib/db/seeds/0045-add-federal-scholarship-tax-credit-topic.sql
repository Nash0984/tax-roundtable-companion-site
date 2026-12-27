-- 0045-add-federal-scholarship-tax-credit-topic.sql
-- Assigns a tax_number_topics group to the 2027 Federal Scholarship Tax Credit parameter added in 0044.

INSERT INTO tax_number_topics (parameter_key, topic, sort_order)
VALUES
  ('federal_scholarship_tax_credit_max', 'School and student loans', 5190)
ON CONFLICT (parameter_key) DO NOTHING;
