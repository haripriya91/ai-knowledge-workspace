import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { InfoTipComponent } from './info-tip.component';
describe('Accessible account information', () => {
  it('supports mouse hover, touch toggle and Escape without a hover-only dependency', () => {
    const f = TestBed.createComponent(InfoTipComponent);
    const c = f.componentInstance;
    c.pointerEnter(new PointerEvent('pointerenter', { pointerType: 'touch' }));
    expect(c.shown).toBeFalse();
    c.toggle();
    f.detectChanges();
    expect(
      f.nativeElement.querySelector('button').getAttribute('aria-expanded'),
    ).toBe('true');
    c.toggle();
    expect(c.shown).toBeFalse();
    c.pointerEnter(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    expect(c.shown).toBeTrue();
    c.onEscape();
    expect(c.shown).toBeFalse();
  });
});

@Component({imports:[InfoTipComponent],template:`<div class="app-content" style="position:fixed;left:40px;top:120px;width:240px;height:60px;overflow:hidden"><app-info-tip label="Clipping regression">This description must stay visible inside the available content area, even when its parent is a small scrolling container.</app-info-tip></div>`})
class ClippedTooltipHost {}

describe('Tooltip overflow regression',()=>{
 it('escapes a clipping container and keeps its complete panel inside content bounds',()=>{
  const f=TestBed.createComponent(ClippedTooltipHost);f.detectChanges();
  const tip=f.debugElement.query(By.directive(InfoTipComponent)).componentInstance as InfoTipComponent;
  tip.pointerEnter(new PointerEvent('pointerenter',{pointerType:'mouse'}));f.detectChanges();
  const panel=f.nativeElement.querySelector('.info-panel') as HTMLElement;
  const bounds=f.nativeElement.querySelector('.app-content').getBoundingClientRect();const rect=panel.getBoundingClientRect();
  expect(panel.matches(':popover-open')).toBeTrue();
  expect(rect.left).toBeGreaterThanOrEqual(bounds.left+12);expect(rect.right).toBeLessThanOrEqual(bounds.right-12);
  expect(panel.contains(document.elementFromPoint(rect.left+4,rect.bottom-4))).toBeTrue();
  panel.dispatchEvent(new Event('scroll'));expect(tip.shown).toBeTrue();
  f.nativeElement.querySelector('.app-content').dispatchEvent(new Event('scroll'));expect(tip.shown).toBeFalse();expect(panel.matches(':popover-open')).toBeFalse();
  f.destroy();
 });
 it('uses the fixed-position fallback when the native popover API is unavailable',()=>{
  const f=TestBed.createComponent(InfoTipComponent);f.detectChanges();const panel=f.nativeElement.querySelector('.info-panel') as HTMLElement;
  Object.defineProperty(panel,'showPopover',{value:undefined,configurable:true});
  f.componentInstance.toggle();f.detectChanges();expect(panel.classList.contains('fallback-open')).toBeTrue();expect(getComputedStyle(panel).position).toBe('fixed');expect(panel.getBoundingClientRect().width).toBeGreaterThan(0);
  f.componentInstance.close();f.detectChanges();expect(panel.classList.contains('fallback-open')).toBeFalse();f.destroy();
 });
});
