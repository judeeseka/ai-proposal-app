-- The name now always comes from the owner's account. Versions that someone has submitted, approved or sent keep theirs.
UPDATE "proposal_versions" SET "salesperson_name" = "users"."name"
FROM "proposals" INNER JOIN "users" ON "users"."id" = "proposals"."owner_id"
WHERE "proposals"."id" = "proposal_versions"."proposal_id"
  AND "proposal_versions"."status" IN ('draft', 'changes_requested')
  AND "proposal_versions"."salesperson_name" IS DISTINCT FROM "users"."name";
