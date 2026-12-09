import { routes } from './app.routes';

describe('rutas principales', () => {
  it('expone rutas recargables para paciente, alta y detalle de derivación', () => {
    const protectedShell = routes.find((route) => Array.isArray(route.children));
    const paths = protectedShell?.children?.map((route) => route.path);

    expect(paths).toContain('pacientes/:id');
    expect(paths).toContain('pacientes/:id/derivar');
    expect(paths).toContain('derivaciones/:id');
  });

  it('protege la gestión visual de usuarios con el guard de administrador', () => {
    const protectedShell = routes.find((route) => Array.isArray(route.children));
    const usersRoute = protectedShell?.children?.find((route) => route.path === 'usuarios');

    expect(usersRoute).toBeDefined();
    expect(usersRoute?.canActivate).toHaveLength(1);
  });

  it('protege la configuración institucional con el guard de administrador', () => {
    const protectedShell = routes.find((route) => Array.isArray(route.children));
    const institutionRoute = protectedShell?.children?.find(
      (route) => route.path === 'institucion',
    );

    expect(institutionRoute).toBeDefined();
    expect(institutionRoute?.canActivate).toHaveLength(1);
  });
});
