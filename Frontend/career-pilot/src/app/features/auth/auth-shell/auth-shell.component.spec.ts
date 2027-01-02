import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../core/services/auth.service';
import { AuthShellComponent } from './auth-shell.component';

@Component({ template: '' })
class BlankComponent {}

describe('AuthShellComponent', () => {
  it('swaps sides without restarting the flight', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { warmUp: () => undefined } },
        provideRouter([
          {
            path: '',
            component: AuthShellComponent,
            children: [
              { path: 'login', component: BlankComponent },
              { path: 'register', component: BlankComponent }
            ]
          }
        ])
      ]
    });
    const harness = await RouterTestingHarness.create('/login?registered=true');
    const root = harness.fixture.nativeElement as HTMLElement;
    const scene = root.querySelector('app-flight-scene');
    expect(root.querySelector('.auth-swapped')).toBeNull();
    expect(root.querySelector('.headline')!.textContent).toBe('Welcome back');

    await harness.navigateByUrl('/register');
    expect(root.querySelector('.auth-swapped')).not.toBeNull();
    expect(root.querySelector('.headline')!.textContent).toBe('Your next job');
    expect(root.querySelector('app-flight-scene')).toBe(scene);
  });
});
