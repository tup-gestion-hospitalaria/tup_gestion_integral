import { auth, db } from '../src/firebase.js';
import { ASSIGNABLE_ROLES } from '../src/user-roles.js';

const [, , email, role] = process.argv;
if (!email || !ASSIGNABLE_ROLES.includes(role)) {
  console.error(
    `Uso: npm run role:set -- usuario@example.com ${ASSIGNABLE_ROLES.join('|')}`
  );
  process.exitCode = 1;
} else {
  try {
    const user = await auth.getUserByEmail(email);
    await auth.setCustomUserClaims(user.uid, { role });
    await db.collection('users').doc(user.uid).set(
      {
        email: user.email,
        displayName: user.displayName || '',
        role,
        status: 'approved',
        active: true,
        updatedAt: new Date()
      },
      { merge: true }
    );
    console.log(`Rol ${role} asignado y cuenta aprobada para ${email}.`);
  } catch (error) {
    console.error('No se pudo asignar el rol:', error.message);
    process.exitCode = 1;
  }
}
