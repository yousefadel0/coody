// Cairo skyline silhouette: mosque + minarets, Cairo Tower, the Nile bridge, palms.
export function Skyline({ class: cls = "" }: { class?: string }) {
  return (
    <svg class={`skyline ${cls}`} viewBox="0 0 480 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {/* far layer: blocks */}
      <path
        fill="#2F3B2A"
        opacity=".38"
        d="M0 120V84h14V70h16v14h10V62h18v22h8V76h20v44zM150 120V74h12V60h14v14h12V66h16v54zM210 120V80h10V58h20v22h10V70h14v50zM330 120V68h16V54h18v14h10V78h16v42zM392 120V76h12V64h14v12h10V58h18v20h12v42z"
      />
      {/* mosque, two minarets */}
      <g fill="#2F3B2A">
        <path d="M40 120V92h60v28z" />
        <path d="M48 92a22 22 0 0 1 44 0z" />
        <path d="M69 70h2v-8h-2z" />
        <circle cx="70" cy="60" r="2.5" />
        <path d="M26 120V44h8v76z" />
        <path d="M24 64h12v4H24zM24 82h12v4H24z" />
        <path d="M26 44l4-14 4 14z" />
        <path d="M106 120V52h7v68z" />
        <path d="M104 70h11v4h-11zM104 88h11v4h-11z" />
        <path d="M106 52l3.5-12 3.5 12z" />
        <path d="M54 120v-14a6 6 0 0 1 12 0v14zM74 120v-14a6 6 0 0 1 12 0v14z" fill="#1d2619" />
      </g>
      {/* Cairo Tower: slim shaft, lattice crown, antenna */}
      <g fill="#2F3B2A">
        <path d="M288 120l5-84h8l5 84z" />
        <path d="M284 36h26l-3 -14h-20z" />
        <path d="M290 22h14v-4h-14z" />
        <path d="M296 18h2V2h-2z" />
        <path d="M289 30h16M289 26h16" stroke="#F6EEDC" stroke-width="1" opacity=".5" />
      </g>
      {/* palms */}
      <g fill="none" stroke="#2F3B2A" stroke-width="3" stroke-linecap="round">
        <path d="M142 120c2-16 0-30-4-42" />
        <path d="M138 78c-8-6-16-6-22 0M138 78c6-8 14-10 22-6M138 78c-2-8-8-12-14-12M138 78c4-6 10-8 14-14M138 78c-6 2-10 8-10 14" />
        <path d="M258 120c-1-12 1-24 5-34" />
        <path d="M263 86c-6-5-14-5-19 0M263 86c5-7 12-8 19-5M263 86c-1-7-6-10-11-10M263 86c4-5 9-7 12-12" />
      </g>
      {/* Qasr El Nil style bridge over the water */}
      <g fill="#2F3B2A">
        <path d="M356 104h124v6H356z" />
        <path d="M360 110v10h6v-6a18 18 0 0 1 36 0v6h6v-6a18 18 0 0 1 36 0v6h6v-6a18 18 0 0 1 30 0v6h6v-10z" />
        <path d="M372 104V92h4v12zM412 104V92h4v12zM452 104V92h4v12z" />
        <path d="M370 92h8v-3h-8zM410 92h8v-3h-8zM450 92h8v-3h-8z" />
      </g>
      {/* ground line */}
      <path d="M0 118h480v2H0z" fill="#2F3B2A" />
    </svg>
  );
}
