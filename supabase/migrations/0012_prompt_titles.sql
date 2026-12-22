-- 0012_prompt_titles — the seed in 0011 kept the instruction sentence in the title for
-- prompt 9; this corrects every title to the heading only. Generated from the same source.

do $$
begin
  update prompt_registry set title = 'FRAMEWORK LIBRARY', updated_at = now() where number = 6 and version = 1;
  update prompt_registry set title = 'AGENT CONTRACT', updated_at = now() where number = 7 and version = 1;
  update prompt_registry set title = 'MARKET RESEARCH AGENT (أول وكيل حقيقي)', updated_at = now() where number = 8 and version = 1;
  update prompt_registry set title = 'AUDIENCE AGENT (Senior Consumer Psychologist)', updated_at = now() where number = 9 and version = 1;
  update prompt_registry set title = 'POSITIONING AGENT (Chief Brand Strategist)', updated_at = now() where number = 10 and version = 1;
  update prompt_registry set title = 'MESSAGING AGENT (Chief Messaging Strategist)', updated_at = now() where number = 11 and version = 1;
  update prompt_registry set title = 'COMMUNICATION STRATEGIST', updated_at = now() where number = 12 and version = 1;
  update prompt_registry set title = 'CONTENT STRATEGIST', updated_at = now() where number = 13 and version = 1;
  update prompt_registry set title = 'CREATIVE DIRECTOR', updated_at = now() where number = 14 and version = 1;
  update prompt_registry set title = 'COPYWRITER', updated_at = now() where number = 15 and version = 1;
  update prompt_registry set title = 'MEDIA BUYING DIRECTOR', updated_at = now() where number = 16 and version = 1;
  update prompt_registry set title = 'CRO SPECIALIST', updated_at = now() where number = 17 and version = 1;
  update prompt_registry set title = 'SALES DIRECTOR', updated_at = now() where number = 18 and version = 1;
  update prompt_registry set title = 'LIFECYCLE DIRECTOR', updated_at = now() where number = 19 and version = 1;
  update prompt_registry set title = 'MARKETING ANALYST', updated_at = now() where number = 20 and version = 1;
  update prompt_registry set title = 'QA OFFICER', updated_at = now() where number = 21 and version = 1;
  update prompt_registry set title = 'GROWTH OPTIMIZER', updated_at = now() where number = 22 and version = 1;
  update prompt_registry set title = 'MARKETING DIRECTOR (ORCHESTRATOR)', updated_at = now() where number = 23 and version = 1;
  update prompt_registry set title = 'UNIVERSAL REASONING ENGINE', updated_at = now() where number = 24 and version = 1;
  update prompt_registry set title = 'WORKFLOW ORCHESTRATOR', updated_at = now() where number = 25 and version = 1;
  update prompt_registry set title = 'CONTEXT DISTRIBUTION ENGINE', updated_at = now() where number = 26 and version = 1;
  update prompt_registry set title = 'PROMPT REGISTRY (البرومتات كود)', updated_at = now() where number = 27 and version = 1;
  update prompt_registry set title = 'DATABASE (قايمة الجداول المطلوبة)', updated_at = now() where number = 28 and version = 1;
  update prompt_registry set title = 'CONTINUOUS LEARNING ENGINE', updated_at = now() where number = 29 and version = 1;
end $$;
