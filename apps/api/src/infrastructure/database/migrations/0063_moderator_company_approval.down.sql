DELETE pr FROM permission_role pr
JOIN permissions p ON p.id = pr.permission_id
JOIN roles r ON r.id = pr.role_id
WHERE r.code = 'MODERATOR' AND p.`key` = 'partner.verify';
