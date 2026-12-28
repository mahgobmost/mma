-- A content rejection is not a parse error.
--
-- 0018 allowed ok / parse_error / http_error. The run route had to record a refused answer, and
-- the only fitting value was parse_error, so a well-formed answer that failed the contract was
-- logged as if the model had broken its JSON: 10 of 28 calls in the first full run read that way
-- while their error_text said `rejected: tagline_missing`. The label made a content problem look
-- like a provider problem. This adds the value the route already means.
alter table stage_calls drop constraint if exists stage_calls_outcome_check;
alter table stage_calls add constraint stage_calls_outcome_check
  check (outcome in ('ok', 'parse_error', 'http_error', 'rejected'));
