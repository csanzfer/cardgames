import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'local/cinquillo',
    loadComponent: () => import('./features/table/table.page').then((m) => m.TablePage),
  },
  {
    path: 'local/mentiroso',
    loadComponent: () => import('./features/table/table.page').then((m) => m.TablePage),
  },
  {
    path: 'local/chinchon',
    loadComponent: () => import('./features/table/table.page').then((m) => m.TablePage),
  },
  {
    path: 'local/pocha',
    loadComponent: () => import('./features/table/table.page').then((m) => m.TablePage),
  },
  {
    path: 'sala/:code',
    loadComponent: () => import('./features/lobby/lobby.page').then((m) => m.LobbyPage),
  },
  {
    path: 'sala/:code/jugar',
    loadComponent: () => import('./features/table/table.page').then((m) => m.TablePage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
