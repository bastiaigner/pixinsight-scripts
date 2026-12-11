#engine v8

#feature-id    NBPaletteMixer : Utilities > NB Palette Mixer
#feature-info  Interactive narrowband palette mixer: presets (SHO, HOO, Foraxx, ...) as PixelMath expressions with slider parameters, per-channel tone, luminance mode, variations grid, live preview, full-resolution apply.

CoreApplication.ensureMinimumVersion( 1, 9, 4 );

#include <pjsr/controls/ImageView.js>
#include <pjsr/TextAlign.jsh>

#define TITLE        "NB Palette Mixer"
#define VERSION      "0.2.0"
#define PREVIEW_SIZE 1200
#define GRID_SIZE    400
#define HISTORY_MAX  50
#define SETTINGS_KEY "NBPaletteMixer/userPresets"

// NOTE: the PixInsight preprocessor strips double-slash comments even inside
// string literals, so strings below write them as \/\/.

// ----------------------------------------------------------------------------
// Built-in presets. Expressions are PixelMath; H, O, S refer to the selected
// input views (after the per-channel tone controls). Parameters:
// `name = default [min, max] "Label"`, one per line.
// Optional `lum` / `lumAmt` switch on luminance mode when the preset loads.
// ----------------------------------------------------------------------------

const FORAXX_G = "((O*H)^(p*~(O*H)))*H + ~((O*H)^(p*~(O*H)))*O";

const BUILTIN_PRESETS = [
   {
      name: "SHO (Hubble)",
      paramsText: 'sG = 1 [0, 2] "S gain (red)"\nhR = 0 [0, 1] "H into red"\nhG = 1 [0, 2] "H gain (green)"\noG = 1 [0, 2] "O gain (blue)"',
      R: "sG*((1-hR)*S + hR*H)", G: "hG*H", B: "oG*O"
   },
   {
      name: "HOO",
      paramsText: 'hG = 1 [0, 2] "H gain (red)"\noMix = 1 [0, 1] "O share of green"\noG = 1 [0, 2] "O gain"',
      R: "hG*H", G: "oG*(oMix*O + (1-oMix)*H)", B: "oG*O"
   },
   {
      name: "Foraxx SHO (dynamic)",
      paramsText: '\/\/ p = 1 is the original Foraxx formula\np = 1 [0.2, 3] "Dynamic strength"\noG = 1 [0, 2] "O gain (blue)"',
      R: "(O^(p*~O))*S + ~(O^(p*~O))*H", G: FORAXX_G, B: "oG*O"
   },
   {
      name: "Foraxx HOO (dynamic)",
      paramsText: '\/\/ p = 1 is the original Foraxx formula\np = 1 [0.2, 3] "Dynamic strength"\nhG = 1 [0, 2] "H gain (red)"\noG = 1 [0, 2] "O gain (blue)"',
      R: "hG*H", G: FORAXX_G, B: "oG*O"
   },
   {
      name: "HSO",
      paramsText: 'hG = 1 [0, 2] "H gain (red)"\nsG = 1 [0, 2] "S gain (green)"\noG = 1 [0, 2] "O gain (blue)"',
      R: "hG*H", G: "sG*S", B: "oG*O"
   },
   {
      name: "HOS",
      paramsText: 'hG = 1 [0, 2] "H gain (red)"\noG = 1 [0, 2] "O gain (green)"\nsG = 1 [0, 2] "S gain (blue)"',
      R: "hG*H", G: "oG*O", B: "sG*S"
   },
   {
      name: "Power blend",
      paramsText: 'pH = 1 [0.2, 3] "H exponent"\npO = 1 [0.2, 3] "O exponent"\npS = 1 [0.2, 3] "S exponent"\n' +
              'rH = 0.5 [0, 2] "Red: H weight"\nrS = 0.5 [0, 2] "Red: S weight"\n' +
              'gH = 0.5 [0, 2] "Green: H weight"\ngO = 0.5 [0, 2] "Green: O weight"\nbO = 1 [0, 2] "Blue: O weight"',
      R: "rH*H^pH + rS*S^pS", G: "gH*H^pH + gO*O^pO", B: "bO*O^pO"
   },
   {
      name: "Max blend",
      paramsText: 'sG = 1 [0, 2] "S gain (red)"\ngMix = 0.5 [0, 1] "Green: O (0) .. H (1)"\noG = 1 [0, 2] "O gain (blue)"',
      R: "max(H, sG*S)", G: "gMix*H + (1-gMix)*O", B: "oG*O"
   },
   {
      name: "HOO + weak-signal boost",
      paramsText: '\/\/ Boosts O where H is weak (faint OIII shells), leaves H filaments alone\n' +
              'k = 1 [0, 4] "O boost where H weak"\ngK = 0.5 [0, 1] "Boost share in green"\nhG = 1 [0, 2] "H gain (red)"',
      R: "hG*H", G: "O + gK*k*~H*O", B: "O + k*~H*O"
   },
   {
      name: "SHO + weak-signal boost",
      paramsText: '\/\/ Boosts O where H is weak (faint OIII shells)\n' +
              'k = 1 [0, 4] "O boost where H weak"\nsG = 1 [0, 2] "S gain (red)"\nhG = 1 [0, 2] "H gain (green)"',
      R: "sG*S", G: "hG*H", B: "O + k*~H*O"
   },
   {
      name: "Ratio HOO (hue from ratio)",
      paramsText: '\/\/ Color from the H:O ratio only; brightness comes from the luminance setting\n' +
              'w = 1 [0.2, 5] "O weight in ratio"',
      R: "H/(H + w*O + 0.0001)", G: "w*O/(H + w*O + 0.0001)", B: "w*O/(H + w*O + 0.0001)",
      lum: "max(H, O)", lumAmt: 1
   },
   {
      name: "Ratio SHO (hue from ratio)",
      paramsText: '\/\/ Color from the S:H:O ratio only; brightness comes from the luminance setting\n' +
              'sW = 1 [0.2, 5] "S weight"\nhW = 1 [0.2, 5] "H weight"\noW = 1 [0.2, 5] "O weight"',
      R: "sW*S/(sW*S + hW*H + oW*O + 0.0001)", G: "hW*H/(sW*S + hW*H + oW*O + 0.0001)", B: "oW*O/(sW*S + hW*H + oW*O + 0.0001)",
      lum: "max(H, O, S)", lumAmt: 1
   },
   {
      name: "Custom",
      paramsText: '\/\/ name = default [min, max] "Label"\n\/\/ e.g.  k = 1 [0, 2] "My gain"',
      R: "H", G: "O", B: "O"
   }
];

const LUM_CHOICES = [
   [ "Off (brightness from mix)", "" ],
   [ "H", "H" ], [ "O", "O" ], [ "S", "S" ],
   [ "max(H, O)", "max(H, O)" ], [ "max(H, O, S)", "max(H, O, S)" ],
   [ "Average H, O", "(H + O)/2" ]
];

// Mutation ranges for the variations grid / random (narrower than slider ranges).
const TONE_RANGE = { b: [ 0, 0.3 ], m: [ 0.05, 0.95 ], g: [ 0.5, 2 ] };
const SAT_RANGE = [ 0.5, 2 ];

// Names a parameter must not take: the inputs and common PixelMath
// functions/constants. ponytail: partial list; PixelMath itself reports any other clash.
const RESERVED = new Set( ( "H O S R G B pi abs acos acosh asin asinh atan atan2 atanh avg bmtf ceil cos cosh " +
   "exp floor frac gauss iif iswitch ln log log2 max mean med median min mod mtf pow random range rescale rnd " +
   "round sdev sign sin sinh sqrt sum tan tanh trunc var width height x y X Y CIEL CIEa CIEb CIEX CIEY CIEZ " +
   "nbM nbL nbA" ).split( " " ) );

const NUM = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?";
const PARAM_RE = new RegExp( "^([A-Za-z_]\\w*)\\s*=\\s*(" + NUM + ")\\s*\\[\\s*(" + NUM + ")\\s*,\\s*(" + NUM + ")\\s*\\]\\s*(?:\"([^\"]*)\")?$" );

/** Parse the Parameters text. Returns [{name, def, min, max, label}]; throws on bad lines. */
function parseParams( text )
{
   const out = [];
   const seen = new Set;
   text.split( "\n" ).forEach( ( raw, i ) =>
   {
      const line = raw.replace( /\/\/.*$/, "" ).trim();
      if ( line.length == 0 )
         return;
      const m = line.match( PARAM_RE );
      if ( !m )
         throw new Error( "Parameters line " + (i+1) + ": cannot parse '" + line + "'. Expected: name = default [min, max] \"Label\"" );
      const p = { name: m[1], def: parseFloat( m[2] ), min: parseFloat( m[3] ), max: parseFloat( m[4] ), label: m[5] || m[1] };
      if ( RESERVED.has( p.name ) )
         throw new Error( "Parameters line " + (i+1) + ": '" + p.name + "' is a reserved name." );
      if ( seen.has( p.name ) )
         throw new Error( "Parameters line " + (i+1) + ": '" + p.name + "' declared twice." );
      if ( !(p.min < p.max) )
         throw new Error( "Parameters line " + (i+1) + ": min must be less than max." );
      p.def = Math.max( p.min, Math.min( p.max, p.def ) );
      seen.add( p.name );
      out.push( p );
   } );
   return out;
}

function fmt( v )
{
   return v.toFixed( 5 );
}

/** Wrap a view id in the per-channel tone curve: black point, midtone (MTF), gain. */
function toneWrap( id, t )
{
   if ( !t || ( t.b == 0 && t.m == 0.5 && t.g == 1 ) )
      return id;
   let x = id;
   if ( t.b > 0 )
      x = "max(0, (" + id + " - " + fmt( t.b ) + ")/" + fmt( 1 - t.b ) + ")";
   if ( t.m != 0.5 )
      x = "mtf(" + fmt( t.m ) + ", " + x + ")";
   if ( t.g != 1 )
      x = "min(1, " + fmt( t.g ) + "*" + x + ")";
   return "(" + x + ")";
}

/** Replace the H/O/S tokens with (tone-wrapped) real view ids. */
function substituteInputs( expr, ids, tone )
{
   return expr.replace( /\b([HOS])\b/g, ( m, c ) => toneWrap( ids[c], tone ? tone[c] : null ) );
}

function usesS( s )
{
   return /\bS\b/.test( s.R + " " + s.G + " " + s.B + " " + ( s.lum || "" ) );
}

function clamp( v, lo, hi )
{
   return Math.max( lo, Math.min( hi, v ) );
}

/** State -> config ready for runPipeline (parses params, fills missing values). Throws on bad params. */
function configFromState( s )
{
   const params = parseParams( s.paramsText );
   const values = {};
   params.forEach( p => values[p.name] = s.values[p.name] === undefined ? p.def : clamp( s.values[p.name], p.min, p.max ) );
   return Object.assign( {}, s, { params: params, values: values } );
}

/**
 * Random variation of a state. spread = fraction of each range to jitter by;
 * spread === null means uniform random over the range.
 */
function mutateState( s, params, spread, opts )
{
   const out = JSON.parse( JSON.stringify( s ) );
   const r = ( v, lo, hi ) => clamp( spread === null ? lo + Math.random()*( hi - lo )
                                                      : v + ( Math.random()*2 - 1 )*spread*( hi - lo ), lo, hi );
   if ( opts.palette )
      params.forEach( p => out.values[p.name] = r( out.values[p.name] === undefined ? p.def : out.values[p.name], p.min, p.max ) );
   if ( opts.tone )
      opts.channels.forEach( c =>
      {
         const t = out.tone[c];
         t.b = r( t.b, TONE_RANGE.b[0], TONE_RANGE.b[1] );
         t.m = r( t.m, TONE_RANGE.m[0], TONE_RANGE.m[1] );
         t.g = r( t.g, TONE_RANGE.g[0], TONE_RANGE.g[1] );
      } );
   if ( opts.look )
   {
      out.sat = r( out.sat, SAT_RANGE[0], SAT_RANGE[1] );
      if ( out.lum.trim().length > 0 )
         out.lumAmt = r( out.lumAmt, 0, 1 );
   }
   return out;
}

// ----------------------------------------------------------------------------
// Processing pipeline: mix -> luminance -> background neutralization -> saturation.
// Runs on a 3-channel target view whose size matches the referenced inputs.
// ----------------------------------------------------------------------------

function paramSymbols( cfg )
{
   return cfg.params.map( p => p.name + "=" + cfg.values[p.name].toFixed( 6 ) );
}

function runPixelMath( targetView, cfg, exprs, extraSymbols )
{
   const P = new PixelMath;
   P.expression = exprs[0];
   if ( exprs.length > 1 )
   {
      P.expression1 = exprs[1];
      P.expression2 = exprs[2];
   }
   P.useSingleExpression = exprs.length == 1;
   P.symbols = paramSymbols( cfg ).concat( extraSymbols || [] ).join( ", " );
   P.generateOutput = true;
   P.rescale = false;
   P.truncate = true;
   P.truncateLower = 0;
   P.truncateUpper = 1;
   P.createNewImage = false;
   if ( !P.executeOn( targetView, false ) )
      throw new Error( "PixelMath failed (see Process Console for the expression error)." );
}

/** The expanded, paste-ready PixelMath expressions for a config. */
function expandedExpressions( cfg, ids )
{
   const e = {
      R: substituteInputs( cfg.R, ids, cfg.tone ),
      G: substituteInputs( cfg.G, ids, cfg.tone ),
      B: substituteInputs( cfg.B, ids, cfg.tone ),
      L: null
   };
   if ( cfg.lum.trim().length > 0 && cfg.lumAmt > 0 )
      // Keep hue from the mix, set brightness (max channel) to L, blended by nbA.
      e.L = "nbM = max($T[0], $T[1], $T[2]); nbL = " + substituteInputs( cfg.lum, ids, cfg.tone ) +
            "; $T*(1 - nbA + nbA*nbL/max(nbM, 0.000001))";
   return e;
}

function runPipeline( targetView, ids, cfg )
{
   const e = expandedExpressions( cfg, ids );
   runPixelMath( targetView, cfg, [ e.R, e.G, e.B ] );

   if ( e.L )
      runPixelMath( targetView, cfg, [ e.L ], [ "nbM", "nbL", "nbA=" + cfg.lumAmt.toFixed( 6 ) ] );

   if ( cfg.bn )
   {
      // ponytail: target = mean of channel medians keeps the stretched background level;
      // switch to a user-picked reference region if busy fields come out tinted.
      const img = targetView.image;
      const r = new Rect( 0, 0, img.width, img.height );
      const target = ( img.median( r, 0, 0 ) + img.median( r, 1, 1 ) + img.median( r, 2, 2 ) ) / 3;
      const BN = new BackgroundNeutralization;
      BN.backgroundReferenceViewId = "";
      BN.backgroundLow = 0;
      BN.backgroundHigh = cfg.bnUpper;
      BN.useROI = false;
      BN.mode = BackgroundNeutralization.RescaleAsNeeded;
      BN.targetBackground = target;
      BN.executeOn( targetView, false );
   }

   if ( cfg.sat != 1 )
   {
      const s = cfg.sat;
      const C = new CurvesTransformation;
      C.c = s > 1 ? [ [0, 0], [1/s, 1], [1, 1] ] : [ [0, 0], [1, s] ];
      C.ct = CurvesTransformation.Linear;
      C.executeOn( targetView, false );
   }
}

/** Render a config on the given input windows; returns a Bitmap. */
function renderBitmap( wins, cfg )
{
   const ids = {};
   for ( const k of [ "H", "O", "S" ] )
      ids[k] = wins[k] ? wins[k].mainView.id : "0";
   const ref = wins.H.mainView.image;
   const win = new ImageWindow( ref.width, ref.height, 3, 32, true, true, "NBPM_render" );
   try
   {
      runPipeline( win.mainView, ids, cfg );
      return win.mainView.image.render();
   }
   finally
   {
      win.forceClose();
   }
}

// ----------------------------------------------------------------------------
// 3x3 grid of bitmaps; click picks one.
// ----------------------------------------------------------------------------

var GridView = class extends Control
{
   constructor( parent )
   {
      super( parent );
      this.bitmaps = [];
      this.onPick = null;
      this.toolTip = "<p>Center (yellow frame) = current settings. Click another cell to adopt it; " +
                     "new variations are then generated around it.</p>";

      this.cellRect = function( i, b )
      {
         const cw = this.width/3, chh = this.height/3;
         const cx = ( i % 3 )*cw, cy = Math.floor( i/3 )*chh;
         const k = Math.min( ( cw - 8 )/b.width, ( chh - 8 )/b.height );
         const w = b.width*k, h = b.height*k;
         const x = cx + ( cw - w )/2, y = cy + ( chh - h )/2;
         return new Rect( Math.round( x ), Math.round( y ), Math.round( x + w ), Math.round( y + h ) );
      };

      this.onPaint = function()
      {
         const g = new Graphics( this );
         g.fillRect( 0, 0, this.width, this.height, new Brush( 0xff202020 ) );
         for ( let i = 0; i < this.bitmaps.length; ++i )
         {
            const b = this.bitmaps[i];
            if ( !b )
               continue;
            const r = this.cellRect( i, b );
            g.drawScaledBitmap( r, b );
            if ( i == 4 )
            {
               g.pen = new Pen( 0xffffcc00, 3 );
               g.drawRect( r );
            }
         }
         g.end();
      };

      this.onMousePress = function( x, y )
      {
         const i = Math.min( 2, Math.floor( x/( this.width/3 ) ) ) + 3*Math.min( 2, Math.floor( y/( this.height/3 ) ) );
         if ( this.onPick && this.bitmaps[i] )
            this.onPick( i );
      };
   }
};

// ----------------------------------------------------------------------------
// Small dialog asking for a preset name.
// ----------------------------------------------------------------------------

var NameDialog = class extends Dialog
{
   constructor( initial )
   {
      super();
      this.windowTitle = "Save preset";
      this.edit = new Edit( this );
      this.edit.text = initial;
      this.edit.minWidth = this.font.width( "M" ) * 30;
      const ok = new PushButton( this );
      ok.text = "Save";
      ok.defaultButton = true;
      ok.onClick = () => this.ok();
      const cancel = new PushButton( this );
      cancel.text = "Cancel";
      cancel.onClick = () => this.cancel();
      const buttons = new HorizontalSizer;
      buttons.spacing = 6;
      buttons.addStretch();
      buttons.add( ok );
      buttons.add( cancel );
      const label = new Label( this );
      label.text = "Preset name:";
      this.sizer = new VerticalSizer;
      this.sizer.margin = 8;
      this.sizer.spacing = 6;
      this.sizer.add( label );
      this.sizer.add( this.edit );
      this.sizer.add( buttons );
      this.adjustToContents();
   }
};

// ----------------------------------------------------------------------------
// Main dialog
// ----------------------------------------------------------------------------

function newGroup( parent, title )
{
   const g = new GroupBox( parent );
   g.title = title;
   g.sizer = new VerticalSizer;
   g.sizer.margin = 6;
   g.sizer.spacing = 4;
   return g;
}

function newPage( parent )
{
   const c = new Control( parent );
   c.sizer = new VerticalSizer;
   c.sizer.margin = 6;
   c.sizer.spacing = 6;
   return c;
}

var MixerDialog = class extends Dialog
{
   constructor()
   {
      super();
      const dlg = this;
      this.windowTitle = TITLE + " " + VERSION;

      this.views = { H: null, O: null, S: null };    // selected full-res views
      this.prevWins = { H: null, O: null, S: null }; // ~1200 px copies (hidden windows)
      this.gridWins = { H: null, O: null, S: null }; // ~400 px copies for the grid
      this.params = [];
      this.values = {};
      this.currentPresetName = "";
      this.userPresets = this.loadUserPresets();
      this.undo = [];
      this.redo = [];
      this.gridMode = false;
      this.gridStates = [];
      this.labelW = this.font.width( "BN upper limit: " );

      // --- debounce -----------------------------------------------------------
      this.timer = new Timer( 0.15, false );
      this.timer.onTimeout = () => dlg.gridMode ? dlg.renderGridCenter() : dlg.updatePreview();
      this.schedule = () => { dlg.timer.stop(); dlg.timer.start(); };

      // --- inputs ---------------------------------------------------------------
      const inputs = newGroup( this, "Inputs (stretched, mono)" );
      const inLabelW = this.font.width( "S (SII): " );
      [ ["H", "H (Ha):"], ["O", "O (OIII):"], ["S", "S (SII):"] ].forEach( ( [key, text] ) =>
      {
         const row = new HorizontalSizer;
         row.spacing = 4;
         const l = new Label( dlg );
         l.text = text;
         l.minWidth = inLabelW;
         l.textAlignment = TextAlign_Right | TextAlign_VertCenter;
         const vl = new ViewList( dlg );
         vl.getMainViews();
         vl.onViewSelected = view => dlg.setInput( key, view );
         row.add( l );
         row.add( vl, 100 );
         inputs.sizer.add( row );
      } );

      // --- presets ------------------------------------------------------------
      this.presetCombo = new ComboBox( this );
      this.presetCombo.onItemSelected = index => dlg.loadPreset( dlg.allPresets()[index] );
      const saveBtn = new PushButton( this );
      saveBtn.text = "Save as...";
      saveBtn.toolTip = "Save everything (expressions, parameters, tone, luminance, post) as a user preset.";
      saveBtn.onClick = () => dlg.savePreset();
      this.deleteBtn = new PushButton( this );
      this.deleteBtn.text = "Delete";
      this.deleteBtn.toolTip = "Delete the selected user preset.";
      this.deleteBtn.onClick = () => dlg.deletePreset();
      const presetRow = new HorizontalSizer;
      presetRow.spacing = 4;
      presetRow.add( this.presetCombo, 100 );
      presetRow.add( saveBtn );
      presetRow.add( this.deleteBtn );

      // === Tab 1: Palette =====================================================
      const palettePage = newPage( this );

      this.paramsBox = new TextBox( palettePage );
      this.paramsBox.setFixedHeight( this.font.height * 6 + 10 );
      this.paramsBox.toolTip = "<p>One parameter per line:<br/><tt>name = default [min, max] \"Label\"</tt><br/>" +
         "\/\/ starts a comment. Sliders rebuild when this box loses focus or on 'Apply params'.</p>";
      this.paramsBox.onLoseFocus = () => dlg.applyParams();
      const applyParamsBtn = new PushButton( palettePage );
      applyParamsBtn.text = "Apply params";
      applyParamsBtn.onClick = () => dlg.applyParams();
      const paramsRow = new HorizontalSizer;
      paramsRow.addStretch();
      paramsRow.add( applyParamsBtn );

      this.slidersGroup = newGroup( palettePage, "Parameters" );
      this.slidersPanel = null;

      const exprGroup = newGroup( palettePage, "Expressions (PixelMath; inputs H, O, S)" );
      this.exprBoxes = {};
      [ "R", "G", "B" ].forEach( ch =>
      {
         const row = new HorizontalSizer;
         row.spacing = 4;
         const l = new Label( exprGroup );
         l.text = ch + ":";
         l.minWidth = dlg.font.width( "R: " );
         l.textAlignment = TextAlign_Right | TextAlign_VertCenter;
         const tb = new TextBox( exprGroup );
         tb.setFixedHeight( dlg.font.height * 2 + 10 );
         tb.onTextUpdated = () => dlg.schedule();
         dlg.exprBoxes[ch] = tb;
         row.add( l );
         row.add( tb, 100 );
         exprGroup.sizer.add( row );
      } );

      palettePage.sizer.add( this.paramsBox );
      palettePage.sizer.add( paramsRow );
      palettePage.sizer.add( this.slidersGroup );
      palettePage.sizer.add( exprGroup );
      palettePage.sizer.addStretch();

      // === Tab 2: Tone & Light ================================================
      const tonePage = newPage( this );

      const toneGroup = newGroup( tonePage, "Input tone (applied to H, O, S before mixing)" );
      toneGroup.toolTip = "<p>Black point clips the floor, midtone &lt; 0.5 lifts faint signal (MTF), gain scales.</p>";
      this.tone = {};
      [ "H", "O", "S" ].forEach( c =>
      {
         dlg.tone[c] = {
            b: dlg.makeSlider( toneGroup, c + " black:", 0, 0.5, 0, 3 ),
            m: dlg.makeSlider( toneGroup, c + " midtone:", 0.01, 0.99, 0.5, 3 ),
            g: dlg.makeSlider( toneGroup, c + " gain:", 0, 3, 1, 2 )
         };
         dlg.tone[c].m.toolTip = "<p>Below 0.5 brightens faint " + c + " signal, above 0.5 darkens it.</p>";
         toneGroup.sizer.add( dlg.tone[c].b );
         toneGroup.sizer.add( dlg.tone[c].m );
         toneGroup.sizer.add( dlg.tone[c].g );
         if ( c != "S" )
            toneGroup.sizer.addSpacing( 4 );
      } );
      const resetToneBtn = new PushButton( toneGroup );
      resetToneBtn.text = "Reset tone";
      resetToneBtn.onClick = () =>
      {
         for ( const c of [ "H", "O", "S" ] )
         {
            dlg.tone[c].b.setValue( 0 );
            dlg.tone[c].m.setValue( 0.5 );
            dlg.tone[c].g.setValue( 1 );
         }
         dlg.schedule();
      };
      toneGroup.sizer.add( resetToneBtn );

      const lumGroup = newGroup( tonePage, "Luminance (hue from mix, brightness from expression)" );
      lumGroup.toolTip = "<p>Keeps the colour of the mix but sets its brightness from this expression. " +
         "Lets weak signal show up as colour without brightening its noise. Empty = off.</p>";
      this.lumCombo = new ComboBox( lumGroup );
      LUM_CHOICES.forEach( ( [label] ) => dlg.lumCombo.addItem( label ) );
      this.lumCombo.onItemSelected = i => { dlg.lumEdit.text = LUM_CHOICES[i][1]; dlg.schedule(); };
      this.lumEdit = new Edit( lumGroup );
      this.lumEdit.toolTip = "<p>Any PixelMath expression using H, O, S and your parameters.</p>";
      this.lumEdit.onTextUpdated = () => dlg.schedule();
      const lumRow = new HorizontalSizer;
      lumRow.spacing = 4;
      lumRow.add( this.lumCombo );
      lumRow.add( this.lumEdit, 100 );
      this.lumAmt = this.makeSlider( lumGroup, "Amount:", 0, 1, 1, 2 );
      lumGroup.sizer.add( lumRow );
      lumGroup.sizer.add( this.lumAmt );

      const postGroup = newGroup( tonePage, "Post" );
      this.bnCheck = new CheckBox( postGroup );
      this.bnCheck.text = "Background neutralization";
      this.bnCheck.checked = false;
      this.bnCheck.onCheck = () => dlg.schedule();
      this.bnUpper = this.makeSlider( postGroup, "BN upper limit:", 0.001, 1, 0.2, 3 );
      this.bnUpper.toolTip = "<p>Pixels above this value are excluded from the background reference.</p>";
      this.sat = this.makeSlider( postGroup, "Saturation:", 0, 3, 1, 2 );
      postGroup.sizer.add( this.bnCheck );
      postGroup.sizer.add( this.bnUpper );
      postGroup.sizer.add( this.sat );

      tonePage.sizer.add( toneGroup );
      tonePage.sizer.add( lumGroup );
      tonePage.sizer.add( postGroup );
      tonePage.sizer.addStretch();

      const tabs = new TabBox( this );
      tabs.addPage( palettePage, "Palette" );
      tabs.addPage( tonePage, "Tone && Light" );

      // --- history ------------------------------------------------------------
      this.backBtn = new PushButton( this );
      this.backBtn.onClick = () => dlg.historyStep( dlg.undo, dlg.redo );
      this.backBtn.toolTip = "Go back to the state before the last preset load / grid pick / random.";
      this.fwdBtn = new PushButton( this );
      this.fwdBtn.onClick = () => dlg.historyStep( dlg.redo, dlg.undo );
      const randomBtn = new PushButton( this );
      randomBtn.text = "Random";
      randomBtn.toolTip = "<p>Uniformly random values for everything ticked under 'Vary' (right panel).</p>";
      randomBtn.onClick = () => dlg.randomize();
      const histRow = new HorizontalSizer;
      histRow.spacing = 4;
      histRow.add( this.backBtn );
      histRow.add( this.fwdBtn );
      histRow.addStretch();
      histRow.add( randomBtn );

      // --- status -----------------------------------------------------------------
      this.status = new Label( this );
      this.status.wordWrapping = true;
      this.status.useRichText = true;

      const left = new VerticalSizer;
      left.spacing = 6;
      left.add( inputs );
      left.add( presetRow );
      left.add( tabs, 100 );
      left.add( histRow );
      left.add( this.status );
      const leftPanel = new Control( this );
      leftPanel.sizer = left;
      leftPanel.setFixedWidth( this.logicalPixelsToPhysical( 480 ) );

      // --- right panel: single preview or variations grid ----------------------
      this.modeBtn = new PushButton( this );
      this.modeBtn.text = "Show variations grid";
      this.modeBtn.onClick = () => dlg.setGridMode( !dlg.gridMode );
      const modeRow = new HorizontalSizer;
      modeRow.add( this.modeBtn );
      modeRow.addStretch();

      this.preview = new ImageView( this );
      this.preview.setMinSize( this.logicalPixelsToPhysical( 500 ), this.logicalPixelsToPhysical( 400 ) );

      this.grid = new GridView( this );
      this.grid.setMinSize( this.logicalPixelsToPhysical( 500 ), this.logicalPixelsToPhysical( 400 ) );
      this.grid.onPick = i => dlg.pickVariation( i );

      this.gridControls = new Control( this );
      this.gridControls.sizer = new HorizontalSizer;
      this.gridControls.sizer.spacing = 8;
      this.spread = new NumericControl( this.gridControls );
      this.spread.label.text = "Spread:";
      this.spread.setRange( 0.01, 1 );
      this.spread.setPrecision( 2 );
      this.spread.slider.setRange( 0, 100 );
      this.spread.setValue( 0.15 );
      this.spread.toolTip = "<p>How far variations stray from the center, as a fraction of each slider's range.</p>";
      const varyLabel = new Label( this.gridControls );
      varyLabel.text = "Vary:";
      varyLabel.textAlignment = TextAlign_Right | TextAlign_VertCenter;
      this.varyPalette = new CheckBox( this.gridControls );
      this.varyPalette.text = "Palette params";
      this.varyPalette.checked = true;
      this.varyTone = new CheckBox( this.gridControls );
      this.varyTone.text = "Input tone";
      this.varyTone.checked = true;
      this.varyLook = new CheckBox( this.gridControls );
      this.varyLook.text = "Saturation/luminance";
      this.varyLook.checked = false;
      const genBtn = new PushButton( this.gridControls );
      genBtn.text = "New variations";
      genBtn.onClick = () => dlg.generateGrid();
      this.gridControls.sizer.add( this.spread, 100 );
      this.gridControls.sizer.add( varyLabel );
      this.gridControls.sizer.add( this.varyPalette );
      this.gridControls.sizer.add( this.varyTone );
      this.gridControls.sizer.add( this.varyLook );
      this.gridControls.sizer.add( genBtn );

      const right = new VerticalSizer;
      right.spacing = 6;
      right.add( modeRow );
      right.add( this.preview, 100 );
      right.add( this.grid, 100 );
      right.add( this.gridControls );
      this.grid.hide();

      const content = new HorizontalSizer;
      content.spacing = 8;
      content.add( leftPanel );
      content.add( right, 100 );

      // --- buttons ----------------------------------------------------------------
      const refreshBtn = new PushButton( this );
      refreshBtn.text = "Refresh";
      refreshBtn.onClick = () => dlg.gridMode ? dlg.generateGrid() : dlg.updatePreview();
      const applyBtn = new PushButton( this );
      applyBtn.text = "Apply (full resolution)";
      applyBtn.onClick = () => dlg.applyFull();
      const closeBtn = new PushButton( this );
      closeBtn.text = "Close";
      closeBtn.onClick = () => dlg.ok();
      const buttons = new HorizontalSizer;
      buttons.spacing = 6;
      buttons.addStretch();
      buttons.add( refreshBtn );
      buttons.add( applyBtn );
      buttons.add( closeBtn );

      this.sizer = new VerticalSizer;
      this.sizer.margin = 8;
      this.sizer.spacing = 8;
      this.sizer.add( content, 100 );
      this.sizer.add( buttons );

      this.onClose = () => { dlg.timer.stop(); dlg.preview.reset(); return true; };

      this.refreshPresetCombo( 0 );
      this.loadPreset( BUILTIN_PRESETS[0], true );
      this.updateHistoryButtons();
      this.ensureLayoutUpdated();
      this.gridControls.hide();
      this.resize( this.logicalPixelsToPhysical( 1450 ), this.logicalPixelsToPhysical( 980 ) );
   }

   makeSlider( parent, label, min, max, value, precision )
   {
      const nc = new NumericControl( parent );
      nc.label.text = label;
      nc.label.minWidth = this.labelW;
      nc.setRange( min, max );
      nc.setPrecision( precision );
      nc.slider.setRange( 0, 1000 );
      nc.setValue( value );
      nc.onValueUpdated = () => this.schedule();
      return nc;
   }

   // --- inputs ------------------------------------------------------------------

   setInput( key, view )
   {
      for ( const wins of [ this.prevWins, this.gridWins ] )
         if ( wins[key] )
         {
            wins[key].forceClose();
            wins[key] = null;
         }
      this.views[key] = null;
      if ( view && !view.isNull )
      {
         if ( view.image.numberOfChannels != 1 )
         {
            this.setStatus( key + ": '" + view.id + "' is not a mono image.", true );
            return;
         }
         this.views[key] = view;
         this.prevWins[key] = this.makeCopy( view, PREVIEW_SIZE, "NBPM_prev_" + key );
         this.gridWins[key] = this.makeCopy( view, GRID_SIZE, "NBPM_grid_" + key );
      }
      this.refreshPresetCombo( this.presetCombo.currentItem );
      if ( this.gridMode )
         this.generateGrid();
      else
         this.schedule();
   }

   makeCopy( view, size, id )
   {
      const src = view.image;
      const k = Math.min( 1, size / Math.max( src.width, src.height ) );
      const img = new Image( src );
      img.resample( k );
      const win = new ImageWindow( img.width, img.height, 1, 32, true, false, id );
      win.mainView.beginProcess( UndoFlag.NoSwapFile );
      win.mainView.image.assign( img );
      win.mainView.endProcess();
      img.free();
      return win;
   }

   // --- state -----------------------------------------------------------------------

   getState()
   {
      const tone = {};
      for ( const c of [ "H", "O", "S" ] )
         tone[c] = { b: this.tone[c].b.value, m: this.tone[c].m.value, g: this.tone[c].g.value };
      return {
         name: this.currentPresetName,
         paramsText: this.paramsBox.text,
         R: this.exprBoxes.R.text, G: this.exprBoxes.G.text, B: this.exprBoxes.B.text,
         values: Object.assign( {}, this.values ),
         tone: tone,
         lum: this.lumEdit.text, lumAmt: this.lumAmt.value,
         bn: this.bnCheck.checked, bnUpper: this.bnUpper.value,
         sat: this.sat.value
      };
   }

   setState( s )
   {
      this.currentPresetName = s.name;
      this.paramsBox.text = s.paramsText;
      this.exprBoxes.R.text = s.R;
      this.exprBoxes.G.text = s.G;
      this.exprBoxes.B.text = s.B;
      for ( const c of [ "H", "O", "S" ] )
      {
         this.tone[c].b.setValue( s.tone[c].b );
         this.tone[c].m.setValue( s.tone[c].m );
         this.tone[c].g.setValue( s.tone[c].g );
      }
      this.lumEdit.text = s.lum;
      const li = LUM_CHOICES.findIndex( ( [, e] ) => e == s.lum );
      this.lumCombo.currentItem = li >= 0 ? li : 0;
      this.lumAmt.setValue( s.lumAmt );
      this.bnCheck.checked = s.bn;
      this.bnUpper.setValue( s.bnUpper );
      this.sat.setValue( s.sat );
      this.values = Object.assign( {}, s.values );
      this.applyParams();
   }

   // --- history -----------------------------------------------------------------------

   pushHistory()
   {
      this.undo.push( this.getState() );
      if ( this.undo.length > HISTORY_MAX )
         this.undo.shift();
      this.redo = [];
      this.updateHistoryButtons();
   }

   historyStep( from, to )
   {
      if ( from.length == 0 )
         return;
      to.push( this.getState() );
      this.setState( from.pop() );
      this.updateHistoryButtons();
      if ( this.gridMode )
         this.generateGrid();
   }

   updateHistoryButtons()
   {
      this.backBtn.text = "< Back (" + this.undo.length + ")";
      this.fwdBtn.text = "Forward (" + this.redo.length + ") >";
      this.backBtn.enabled = this.undo.length > 0;
      this.fwdBtn.enabled = this.redo.length > 0;
   }

   // --- presets -----------------------------------------------------------------

   allPresets()
   {
      return BUILTIN_PRESETS.concat( this.userPresets );
   }

   refreshPresetCombo( index )
   {
      this.presetCombo.clear();
      const noS = !this.views.S;
      BUILTIN_PRESETS.forEach( p => this.presetCombo.addItem( p.name + ( noS && usesS( p ) ? "  (needs S)" : "" ) ) );
      this.userPresets.forEach( p => this.presetCombo.addItem( "* " + p.name + ( noS && usesS( p ) ? "  (needs S)" : "" ) ) );
      this.presetCombo.currentItem = clamp( index, 0, this.presetCombo.numberOfItems - 1 );
      this.deleteBtn.enabled = this.presetCombo.currentItem >= BUILTIN_PRESETS.length;
   }

   loadPreset( preset, initial )
   {
      this.deleteBtn.enabled = this.presetCombo.currentItem >= BUILTIN_PRESETS.length;
      if ( !initial )
         this.pushHistory();
      // Built-ins only define the palette (and maybe luminance); user presets are full states.
      const s = Object.assign( this.getState(), { values: {} }, JSON.parse( JSON.stringify( preset ) ) );
      this.setState( s );
      if ( this.gridMode )
         this.generateGrid();
   }

   savePreset()
   {
      const nd = new NameDialog( this.currentPresetName || "My palette" );
      if ( !nd.execute() )
         return;
      const name = nd.edit.text.trim();
      if ( name.length == 0 )
         return;
      const preset = Object.assign( this.getState(), { name: name } );
      const i = this.userPresets.findIndex( p => p.name == name );
      if ( i >= 0 )
         this.userPresets[i] = preset;
      else
         this.userPresets.push( preset );
      Settings.write( SETTINGS_KEY, DataType.String, JSON.stringify( this.userPresets ) );
      this.currentPresetName = name;
      this.refreshPresetCombo( BUILTIN_PRESETS.length + this.userPresets.findIndex( p => p.name == name ) );
      this.setStatus( "Saved preset '" + name + "'." );
   }

   deletePreset()
   {
      const i = this.presetCombo.currentItem - BUILTIN_PRESETS.length;
      if ( i < 0 )
         return;
      const name = this.userPresets[i].name;
      this.userPresets.splice( i, 1 );
      Settings.write( SETTINGS_KEY, DataType.String, JSON.stringify( this.userPresets ) );
      this.refreshPresetCombo( 0 );
      this.loadPreset( BUILTIN_PRESETS[0] );
      this.setStatus( "Deleted preset '" + name + "'." );
   }

   loadUserPresets()
   {
      try
      {
         const s = Settings.read( SETTINGS_KEY, DataType.String );
         if ( Settings.lastReadOK && s )
            // v0.1 presets stored `params` instead of `paramsText`.
            return JSON.parse( s ).map( p => p.paramsText === undefined ? Object.assign( { paramsText: p.params }, p ) : p );
      }
      catch ( e )
      {
         console.warningln( TITLE + ": could not read user presets: " + e );
      }
      return [];
   }

   // --- parameters / sliders ----------------------------------------------------

   applyParams()
   {
      let params;
      try
      {
         params = parseParams( this.paramsBox.text );
      }
      catch ( e )
      {
         this.setStatus( e.message, true );
         return;
      }

      // Keep values of params that survive (clamped); new ones get defaults.
      const values = {};
      params.forEach( p =>
      {
         const v = this.values[p.name];
         values[p.name] = v === undefined ? p.def : clamp( v, p.min, p.max );
      } );
      this.params = params;
      this.values = values;
      this.rebuildSliders();
      this.schedule();
   }

   rebuildSliders()
   {
      if ( this.slidersPanel )
      {
         this.slidersGroup.sizer.remove( this.slidersPanel );
         this.slidersPanel.hide();
      }
      const panel = new Control( this.slidersGroup );
      panel.sizer = new VerticalSizer;
      panel.sizer.spacing = 4;
      const labelW = Math.max( this.labelW, ...this.params.map( p => this.font.width( p.label + ": " ) ) );
      if ( this.params.length == 0 )
      {
         const l = new Label( panel );
         l.text = "(no parameters declared)";
         panel.sizer.add( l );
      }
      this.params.forEach( p =>
      {
         const nc = new NumericControl( panel );
         nc.label.text = p.label + ":";
         nc.label.minWidth = labelW;
         nc.setRange( p.min, p.max );
         nc.setPrecision( 3 );
         nc.slider.setRange( 0, 1000 );
         nc.setValue( this.values[p.name] );
         nc.toolTip = p.name;
         nc.onValueUpdated = v => { this.values[p.name] = v; this.schedule(); };
         panel.sizer.add( nc );
      } );
      this.slidersGroup.sizer.add( panel );
      this.slidersPanel = panel;
   }

   // --- rendering -----------------------------------------------------------------

   /** Returns an error string, or null if inputs fit the state's expressions. */
   validate( s )
   {
      if ( !this.views.H || !this.views.O )
         return "Select H and O inputs.";
      if ( usesS( s ) && !this.views.S )
         return "These expressions use S: select an S (SII) input.";
      const h = this.views.H.image;
      for ( const k of [ "O", "S" ] )
         if ( this.views[k] && ( this.views[k].image.width != h.width || this.views[k].image.height != h.height ) )
            return k + " has different dimensions than H.";
      return null;
   }

   /** Validate + build config for the current UI state; null (with status) on error. */
   currentConfig()
   {
      const s = this.getState();
      const err = this.validate( s );
      if ( err )
      {
         this.setStatus( err, true );
         return null;
      }
      try
      {
         return configFromState( s );
      }
      catch ( e )
      {
         this.setStatus( e.message, true );
         return null;
      }
   }

   updatePreview()
   {
      this.timer.stop();
      const cfg = this.currentConfig();
      if ( !cfg )
         return;
      try
      {
         const bmp = renderBitmap( this.prevWins, cfg );
         if ( this.preview.isValid )
            this.preview.regenerate( bmp );
         else
         {
            this.preview.setImage( bmp );
            this.preview.zoomToFit();
         }
         bmp.clear();
         this.setStatus( "Preview OK." );
      }
      catch ( e )
      {
         this.setStatus( e.message, true );
      }
   }

   // --- variations grid -------------------------------------------------------------

   setGridMode( on )
   {
      this.gridMode = on;
      this.modeBtn.text = on ? "Show single preview" : "Show variations grid";
      if ( on )
      {
         this.preview.hide();
         this.grid.show();
         this.gridControls.show();
         this.generateGrid();
      }
      else
      {
         this.grid.hide();
         this.gridControls.hide();
         this.preview.show();
         this.updatePreview();
      }
   }

   mutateOpts()
   {
      return {
         palette: this.varyPalette.checked,
         tone: this.varyTone.checked,
         look: this.varyLook.checked,
         channels: [ "H", "O", "S" ].filter( c => this.views[c] )
      };
   }

   generateGrid()
   {
      this.timer.stop();
      const cfg = this.currentConfig();
      if ( !cfg )
         return;
      const center = this.getState();
      center.values = cfg.values;
      const opts = this.mutateOpts();
      this.gridStates = [];
      for ( let i = 0; i < 9; ++i )
         this.gridStates.push( i == 4 ? center : mutateState( center, cfg.params, this.spread.value, opts ) );
      const t0 = Date.now();
      try
      {
         this.grid.bitmaps = this.gridStates.map( s => renderBitmap( this.gridWins, configFromState( s ) ) );
         this.grid.update();
         this.setStatus( "9 variations in " + ( ( Date.now() - t0 )/1000 ).toFixed( 1 ) + " s. Click one to adopt it." );
      }
      catch ( e )
      {
         this.setStatus( e.message, true );
      }
   }

   renderGridCenter()
   {
      this.timer.stop();
      const cfg = this.currentConfig();
      if ( !cfg || this.grid.bitmaps.length != 9 )
         return;
      try
      {
         const s = this.getState();
         // BN is a global post step, not a varied one: push it to every tile and redraw all 9.
         const bnChanged = this.gridStates.some( g => g.bn != s.bn || g.bnUpper != s.bnUpper );
         this.gridStates[4] = s;
         if ( bnChanged )
         {
            this.gridStates.forEach( g => { g.bn = s.bn; g.bnUpper = s.bnUpper; } );
            this.grid.bitmaps = this.gridStates.map( ( g, i ) => i == 4 ? renderBitmap( this.gridWins, cfg )
                                                                        : renderBitmap( this.gridWins, configFromState( g ) ) );
         }
         else
            this.grid.bitmaps[4] = renderBitmap( this.gridWins, cfg );
         this.grid.update();
         this.setStatus( bnChanged ? "Background neutralization applied to all variations."
                                   : "Center updated. 'New variations' to re-spread around it." );
      }
      catch ( e )
      {
         this.setStatus( e.message, true );
      }
   }

   pickVariation( i )
   {
      if ( i == 4 )
         return;
      this.pushHistory();
      this.setState( this.gridStates[i] );
      this.generateGrid();
   }

   randomize()
   {
      const cfg = this.currentConfig();
      if ( !cfg )
         return;
      this.pushHistory();
      const s = this.getState();
      s.values = cfg.values;
      this.setState( mutateState( s, cfg.params, null, this.mutateOpts() ) );
      if ( this.gridMode )
         this.generateGrid();
   }

   // --- apply ---------------------------------------------------------------------

   applyFull()
   {
      this.timer.stop();
      const cfg = this.currentConfig();
      if ( !cfg )
         return;
      const ids = {};
      for ( const k of [ "H", "O", "S" ] )
         ids[k] = this.views[k] ? this.views[k].id : "0";
      const ref = this.views.H.image;
      const id = "NB_" + ( this.currentPresetName || "mix" ).replace( /\W+/g, "_" );
      const win = new ImageWindow( ref.width, ref.height, 3, 32, true, true, id );
      try
      {
         const e = expandedExpressions( cfg, ids );
         console.show();
         console.writeln( "<end><cbr><br><b>" + TITLE + "</b> -> " + win.mainView.id );
         console.writeln( "Preset: " + this.currentPresetName );
         console.writeln( "Inputs: H=" + ids.H + "  O=" + ids.O + "  S=" + ( this.views.S ? ids.S : "-" ) );
         console.writeln( "Tone: " + [ "H", "O", "S" ].map( c =>
            c + "(black " + cfg.tone[c].b.toFixed( 3 ) + ", mid " + cfg.tone[c].m.toFixed( 3 ) + ", gain " + cfg.tone[c].g.toFixed( 2 ) + ")" ).join( "  " ) );
         console.writeln( "Symbols: " + paramSymbols( cfg ).join( ", " ) );
         console.writeln( "PixelMath R: " + e.R );
         console.writeln( "PixelMath G: " + e.G );
         console.writeln( "PixelMath B: " + e.B );
         if ( e.L )
            console.writeln( "Luminance pass (single expr, symbols nbM, nbL, nbA=" + cfg.lumAmt.toFixed( 3 ) + "): " + e.L );
         console.writeln( "BN: " + ( cfg.bn ? "on, upper=" + cfg.bnUpper.toFixed( 3 ) : "off" ) +
                          "   Saturation: " + cfg.sat.toFixed( 2 ) );
         runPipeline( win.mainView, ids, cfg );
         win.show();
         win.zoomToFit();
         this.setStatus( "Created " + win.mainView.id + "." );
      }
      catch ( err )
      {
         win.forceClose();
         this.setStatus( err.message, true );
      }
   }

   setStatus( text, isError )
   {
      this.status.text = isError ? "<b><font color=\"#d04040\">" + text + "</font></b>" : text;
      if ( isError )
         console.warningln( TITLE + ": " + text );
   }

   cleanup()
   {
      this.timer.stop();
      for ( const wins of [ this.prevWins, this.gridWins ] )
         for ( const k of [ "H", "O", "S" ] )
            if ( wins[k] )
            {
               wins[k].forceClose();
               wins[k] = null;
            }
   }
};

function main()
{
   const dlg = new MixerDialog;
   try
   {
      dlg.execute();
   }
   finally
   {
      dlg.cleanup();
   }
}

main();
