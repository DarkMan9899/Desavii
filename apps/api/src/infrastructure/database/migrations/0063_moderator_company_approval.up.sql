-- The Moderator may approve companies (owner decision D24, TD-035). A new
-- database receives this right from seed 004; a database that already holds
-- data receives it here, because production does not run the seeds. Adds at
-- most one row. On an empty database it finds no role and adds nothing.
INSERT IGNORE INTO permission_role (permission_id, role_id)
SELECT p.id, r.id
FROM permissions p
JOIN roles r ON r.code = 'MODERATOR'
WHERE p.`key` = 'partner.verify';
