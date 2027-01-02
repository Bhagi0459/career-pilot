import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../core/services/auth.service';
import { AuthShellComponent } from './auth-shell.component';

@Component({ template: '' })
class BlankComponent {}

describe('AuthShellComponent', () => {
  it('swaps sides and replaces only the letters that differ', async () => {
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
    const board = () => root.querySelector('.board')!.textContent!.replace(/\s+/g, ' ').trim();
    const blank = root.querySelectorAll('.tile')[7];
    expect(root.querySelector('.auth-swapped')).toBeNull();
    expect(board().replace(/ /g, '')).toBe('WELCOMEBACK');

    await harness.navigateByUrl('/register');
    expect(root.querySelector('.auth-swapped')).not.toBeNull();
    expect(board().replace(/ /g, '')).toBe('YOURNEXTJOB');
    expect(root.querySelectorAll('.tile')[7]).toBe(blank);
  });
});
