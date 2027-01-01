import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { InterviewFormComponent } from './interview-form.component';

describe('InterviewFormComponent', () => {
  // Only proves something when the machine is not on UTC; the CI job sets TZ for that reason.
  it('keeps the interview time when it is saved without changes', () => {
    TestBed.configureTestingModule({
      imports: [InterviewFormComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }), queryParamMap: convertToParamMap({}) } }
        }
      ]
    });
    const httpMock = TestBed.inject(HttpTestingController);
    const component = TestBed.createComponent(InterviewFormComponent).componentInstance;
    const scheduledAt = '2027-01-14T04:30:00.000Z';
    httpMock
      .expectOne(`${environment.apiUrl}/interviews/3`)
      .flush({ id: 3, jobApplicationId: 1, round: 'Tech', scheduledAt, status: 'Scheduled', notes: null });

    component.submit();

    const save = httpMock.expectOne((request) => request.method === 'PUT');
    expect(save.request.body.scheduledAt).toBe(scheduledAt);
  });
});
