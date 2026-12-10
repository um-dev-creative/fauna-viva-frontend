import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTestTranslate } from '../../../testing/translate';
import { AgendaService } from './agenda.service';
import { dayOf } from './agenda-time';
import { Cupo } from './models/agenda.model';
import { ChosenSlot, SlotPickerComponent } from './slot-picker.component';

const slot = (hour: number, professional = 'f1'): Cupo => ({
  profesionalId: professional,
  sedeId: 's1',
  desde: `2026-10-20T${String(hour).padStart(2, '0')}:00:00Z`,
  hasta: `2026-10-20T${String(hour + 1).padStart(2, '0')}:00:00Z`,
});

@Component({
  imports: [SlotPickerComponent],
  template: `<app-slot-picker [sedeId]="site()" servicioId="v1" [startDay]="start()" [professionalName]="name" (chosen)="picked = $event" />`,
})
class Host {
  site = signal('s1');
  start = signal<string | undefined>('2026-10-20');
  picked: ChosenSlot | null = null;
  name = (id: string) => (id === 'f1' ? 'Dra. Rojas' : 'Dr. Pérez');
}

describe('SlotPickerComponent', () => {
  let service: jasmine.SpyObj<AgendaService>;

  const setup = async () => {
    TestBed.configureTestingModule({ providers: [provideTestTranslate(), { provide: AgendaService, useValue: service }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
    return { fixture, el, settle, button };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<AgendaService>('AgendaService', ['slots']);
    service.slots.and.resolveTo([slot(14, 'f2'), slot(13)]);
  });

  it('asks for the free slots of the chosen day, from 04:00 UTC (Caracas midnight) to the next 04:00', async () => {
    await setup();

    expect(service.slots).toHaveBeenCalledWith({
      sedeId: 's1',
      servicioId: 'v1',
      profesional: undefined,
      desde: '2026-10-20T04:00:00.000Z',
      hasta: '2026-10-21T04:00:00.000Z',
    });
  });

  it('lists the slots by time with the professional, and reports the one that is chosen', async () => {
    const { fixture, el, settle } = await setup();
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('ul button')];

    expect(buttons[0].textContent).toContain('Dra. Rojas');
    expect(buttons[1].textContent).toContain('Dr. Pérez');

    buttons[1].click();
    await settle();

    expect(fixture.componentInstance.picked).toEqual({ profesionalId: 'f2', inicio: '2026-10-20T14:00:00Z' });
    expect(el.querySelectorAll('ul button')[1].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelectorAll('ul button')[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('moves to the next and the previous day, asking again each time', async () => {
    const { button, settle } = await setup();

    button('Día siguiente').click();
    await settle();
    expect(service.slots.calls.mostRecent().args[0].desde).toBe('2026-10-21T04:00:00.000Z');

    button('Día anterior').click();
    button('Día anterior').click();
    await settle();
    expect(service.slots.calls.mostRecent().args[0].desde).toBe('2026-10-19T04:00:00.000Z');
  });

  it('reloads when the site changes', async () => {
    const { fixture, settle } = await setup();

    fixture.componentInstance.site.set('s2');
    await settle();

    expect(service.slots.calls.mostRecent().args[0].sedeId).toBe('s2');
  });

  it('says so when there are no free slots and when they cannot be read', async () => {
    service.slots.and.resolveTo([]);
    const none = await setup();
    expect(none.el.textContent).toContain('No hay horarios libres');

    TestBed.resetTestingModule();
    service.slots.and.rejectWith(new Error('x'));
    const failed = await setup();
    expect(failed.el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
  });

  it('starts today when no day is given', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTranslate(), { provide: AgendaService, useValue: service }] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.start.set(undefined);
    fixture.detectChanges();
    await fixture.whenStable();

    const first = service.slots.calls.mostRecent().args[0];
    expect(dayOf(first.desde)).toBe(dayOf(new Date()));
  });

  it('ignores an older answer that arrives after a newer one', async () => {
    let releaseFirst!: (v: Cupo[]) => void;
    service.slots.and.returnValues(new Promise((r) => (releaseFirst = r)), Promise.resolve([slot(15)]));
    const { fixture, el, settle } = await setup();

    fixture.componentInstance.site.set('s2');
    await settle();
    releaseFirst([slot(13), slot(14)]);
    await settle();

    expect(el.querySelectorAll('ul button').length).toBe(1);
  });
});
