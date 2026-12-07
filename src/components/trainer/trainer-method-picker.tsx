"use client";
import { useEffect,useId,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/i18n/language-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { FormulaCubeImage,FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { getFaceHexColors } from "@/lib/cube/cube-appearance";
import { alignLastLayerAlgorithm,rotateAlgorithmByYOffset,rotateFaceletsByYOffset,type FormulaRotationOffset } from "@/lib/formulas/formula-rotation";

export type TrainerMethod = { id: string; name: string; algo: string; facelets?: string };

export function TrainerMethodPicker({ methods,value,disabled,onChange,phase,rotation }: {
  methods: TrainerMethod[]; value: string; disabled: boolean; onChange(id: string): void;
  phase: "f2l" | "oll" | "pll"; rotation: FormulaRotationOffset;
}) {
  const { t } = useLanguage();
  const { faceColors,orientation } = useCubeAppearance();
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position,setPosition] = useState<{left:number;top:number;width:number;maxHeight:number;transform?:string} | null>(null);
  const open = position !== null && !disabled;
  const selected = methods.find(method => method.id === value) ?? methods[0];
  const topColors = getFaceHexColors(orientation,"cubing-js");
  function close() { setPosition(null); }
  function show() {
    const rect = buttonRef.current!.getBoundingClientRect();
    const width = Math.min(300,window.innerWidth-24);
    const below = window.innerHeight-rect.bottom-16;
    const height = Math.min(300,Math.max(below,rect.top-16));
    const placeBelow = below >= Math.min(240,height);
    setPosition({left:Math.max(12,Math.min(rect.right-width,window.innerWidth-width-12)),top:placeBelow?rect.bottom+6:rect.top-6,width,maxHeight:height,transform:placeBelow?undefined:"translateY(-100%)"});
  }
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) { setPosition(null); }
    };
    const resize = () => { setPosition(null); };
    document.addEventListener("pointerdown",dismiss);
    window.addEventListener("resize",resize);
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({preventScroll:true});
    return () => { document.removeEventListener("pointerdown",dismiss); window.removeEventListener("resize",resize); };
  },[open]);
  return <>
    <button ref={buttonRef} type="button" className="trainer-method-trigger" aria-label={t("切换公式方法")} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?id:undefined} disabled={disabled}
      onClick={() => { if(open)close();else show(); }} onKeyDown={event => { if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();show();} }}>
      <span>{t(selected?.name??"")}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open && createPortal(<div className="trainer-method-layer">
      <div ref={menuRef} id={id} role="listbox" aria-label={t("切换公式方法")} className="trainer-method-menu" style={position!}
        onBlur={event => { if(!event.currentTarget.contains(event.relatedTarget)){close();} }}
        onKeyDown={event => {
          if(event.key==="Escape"){event.preventDefault();close();buttonRef.current?.focus();}
          if(["ArrowDown","ArrowUp","Home","End"].includes(event.key)){
            event.preventDefault();const options=Array.from(menuRef.current!.querySelectorAll<HTMLButtonElement>('[role="option"]'));
            const index=options.indexOf(document.activeElement as HTMLButtonElement);
            options[event.key==="Home"?0:event.key==="End"?options.length-1:(index+(event.key==="ArrowUp"?-1:1)+options.length)%options.length]?.focus();
          }
        }}>
        {methods.map(method => {
          const facelets=rotateFaceletsByYOffset(method.facelets,rotation);
          const algo=phase==="f2l" ? rotateAlgorithmByYOffset(method.algo,rotation) : alignLastLayerAlgorithm(method.algo,rotation);
          return <button key={method.id} type="button" role="option" aria-selected={value===method.id} className="trainer-method-option"
            onClick={()=>{close();onChange(method.id);buttonRef.current?.focus();}}>
            {facelets ? phase==="f2l" ? <FormulaCubeImage facelets={facelets} faceColors={faceColors} className="trainer-method-image"/> : <FormulaTopViewImage transparentBackground facelets={facelets} faceColors={topColors} className="trainer-method-image"/> : <span className="trainer-method-image"/>}
            <span className="trainer-method-copy"><span className="trainer-method-name">{t(method.name)}</span><span className="trainer-method-algo">{algo}</span></span>
            <span className="trainer-method-check" aria-hidden="true">{value===method.id?"✓":""}</span>
          </button>;
        })}
      </div>

    </div>,document.body)}
  </>;
}
