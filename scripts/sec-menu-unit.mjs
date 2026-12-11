/** Simula regra do menu: Painel Admin só com is_super_admin === true */
function getIsSuperAdmin(lawyer) {
  if (!lawyer) return false
  if (lawyer.is_super_admin === true) return true
  if (lawyer.is_super_admin === false) return false
  return lawyer.role === 'super_admin'
}

const cases = [
  [{ is_super_admin: false, role: 'lawyer', office_role: 'owner', cargo: 'CEO / Dono' }, false, 'dono escritorio'],
  [{ is_super_admin: false, role: 'super_admin' }, false, 'flag false beats role'],
  [{ is_super_admin: true, role: 'lawyer' }, true, 'flag true'],
  [{ is_super_admin: null, role: 'lawyer' }, false, 'normal null'],
]

let fail = 0
for (const [input, expected, label] of cases) {
  const showAdmin = getIsSuperAdmin(input)
  const ok = showAdmin === expected
  if (!ok) fail++
  console.log(ok ? 'OK' : 'FAIL', label, 'menuAdmin=', showAdmin)
}
process.exit(fail ? 1 : 0)
