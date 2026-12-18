# make-feedback-form.ps1 - makes feedback-form.pdf, the one-page form for play testers.
# Change the texts below and run it again to get a new form. It needs nothing installed.
# Positions are in points (72 per inch), counted from the top-left of a US Letter page.
param([string]$Out = (Join-Path $PSScriptRoot '..\feedback-form.pdf'))

$pageWidth = 612; $pageHeight = 792
$pageCount = 1
$inv = [Globalization.CultureInfo]::InvariantCulture
$objects = New-Object Collections.ArrayList   # every object in the PDF; number 1 is at index 0
$fields = New-Object Collections.ArrayList
# Each page has its own drawing and its own things to click (in tab order). Objects 4, 5 and so on
# are the pages themselves. Use-Page picks the page that everything below goes on.
$pageTexts = @(1..$pageCount | ForEach-Object { New-Object Text.StringBuilder })
$pageAnnots = @(1..$pageCount | ForEach-Object { ,(New-Object Collections.ArrayList) })
function Use-Page($n) {
  $script:page = $pageTexts[$n - 1]
  $script:annots = $pageAnnots[$n - 1]
  $script:pageObject = 3 + $n
}

function Format-Num($n) { ([double]$n).ToString('0.##', $inv) }
function Format-Text($s) { '(' + ($s -replace '([\\()])', '\$1') + ')' }
function Format-Name($s) { '/' + ($s -replace ' ', '#20') }
function Add-Object($body) { [void]$objects.Add($body); $objects.Count }
function Add-Stream($dict, $body) { Add-Object "<< $dict /Length $($body.Length) >>`nstream`n$body`nendstream" }

$colors = @{
  dark = '0.125 0.129 0.145'; white = '1 1 1'; red = '0.769 0.322 0.29'; blue = '0.302 0.49 0.749'
  text = '0.176 0.18 0.20'; soft = '0.40 0.404 0.427'; line = '0.855 0.843 0.824'; field = '0.965 0.96 0.953'; edge = '0.60 0.60 0.62'
}
function Write-Label($x, $y, $s, $size = 9.5, $font = 'F1', $color = 'text') {
  [void]$page.AppendLine("BT $($colors[$color]) rg /$font $(Format-Num $size) Tf $(Format-Num $x) $(Format-Num ($pageHeight - $y)) Td $(Format-Text $s) Tj ET")
}
function Write-Box($x, $y, $w, $h, $color) {
  [void]$page.AppendLine("$($colors[$color]) rg $(Format-Num $x) $(Format-Num ($pageHeight - $y - $h)) $(Format-Num $w) $(Format-Num $h) re f")
}
function Write-Heading($y, $s, $color) {
  Write-Label 36 $y $s 12.5 'F2' $color
  Write-Box 36 ($y + 5) 540 1 'line'
}
function Get-Rect($x, $y, $w, $h) { "[$(Format-Num $x) $(Format-Num ($pageHeight - $y - $h)) $(Format-Num ($x + $w)) $(Format-Num ($pageHeight - $y))]" }

# A box to type in, which takes no more than what fits (and no more than $Max characters, if given).
# The box is part of the page, since PDF viewers redraw a field once it's filled in.
function Add-TextField($name, $tip, $x, $y, $w, $h, [switch]$Multiline, [switch]$Centered, $Max = 0) {
  # The frame is a real line, which viewers never draw thinner than a pixel. A thin strip of color can vanish.
  Write-Box $x $y $w $h 'field'
  [void]$page.AppendLine("$($colors.edge) RG 0.9 w $(Format-Num $x) $(Format-Num ($pageHeight - $y - $h)) $(Format-Num $w) $(Format-Num $h) re S")
  $flags = if ($Multiline) { 4096 } else { 8388608 }  # 8388608 = stop when the box is full. The big boxes scroll, as pasted results are long
  $align = if ($Centered) { 1 } else { 0 }
  $limit = if ($Max) { "/MaxLen $Max" } else { '' }
  $side = if ($Centered) { 1.5 } else { 4 }  # space left and right of the text
  $w -= 2 * $side; $h -= 4
  $look = Add-Stream "/Type /XObject /Subtype /Form /BBox [0 0 $(Format-Num $w) $(Format-Num $h)] /Resources << /Font << /Helv 1 0 R >> >>" '/Tx BMC EMC'
  $n = Add-Object ("<< /Type /Annot /Subtype /Widget /FT /Tx /F 4 /P $pageObject 0 R /T $(Format-Text $name) /TU $(Format-Text $tip) /Ff $flags $limit /Q $align " +
    "/Rect $(Get-Rect ($x + $side) ($y + 2) $w $h) /DA (/Helv 9.5 Tf 0 0 0 rg) /V () /BS << /W 0 >> /AP << /N $look 0 R >> >>")
  [void]$annots.Add($n); [void]$fields.Add($n)
}
# Objects 1 to 3 and the pages have a fixed job, and are filled in at the end.
1..(3 + $pageCount) | ForEach-Object { [void]$objects.Add('') }  # 1 = font, 2 = bold font, 3 = pages, 4 on = the pages

# What checkboxes and round buttons look like, off and on.
$boxStart = "$($colors.field) rg $($colors.edge) RG 0.9 w 0.5 0.5 10 10 re B"
$small = '/Type /XObject /Subtype /Form /BBox [0 0 11 11]'
$circle = '10.5 5.5 m 10.5 8.26 8.26 10.5 5.5 10.5 c 2.74 10.5 0.5 8.26 0.5 5.5 c 0.5 2.74 2.74 0.5 5.5 0.5 c 8.26 0.5 10.5 2.74 10.5 5.5 c h'
$dot = '8.3 5.5 m 8.3 7.05 7.05 8.3 5.5 8.3 c 3.95 8.3 2.7 7.05 2.7 5.5 c 2.7 3.95 3.95 2.7 5.5 2.7 c 7.05 2.7 8.3 3.95 8.3 5.5 c h'
$boxOff = Add-Stream $small $boxStart
$boxOn = Add-Stream $small "$boxStart $($colors.blue) RG 1.8 w 1 J 1 j 2.6 5.6 m 4.7 3.3 l 8.5 8.1 l S"
$dotOff = Add-Stream $small "$($colors.field) rg $($colors.edge) RG 0.9 w $circle B"
$dotOn = Add-Stream $small "$($colors.field) rg $($colors.edge) RG 0.9 w $circle B $($colors.blue) rg $dot f"

function Add-Checkbox($name, $tip, $x, $y) {
  $n = Add-Object ("<< /Type /Annot /Subtype /Widget /FT /Btn /F 4 /P $pageObject 0 R /T $(Format-Text $name) /TU $(Format-Text $tip) /V /Off /AS /Off " +
    "/Rect $(Get-Rect $x $y 11 11) /DA (/ZaDb 0 Tf 0 0 0 rg) /MK << /CA (4) >> /AP << /N << /Yes $boxOn 0 R /Off $boxOff 0 R >> >> >>")
  [void]$annots.Add($n); [void]$fields.Add($n)
}

# Pick one. $choices are the texts and $xs where each of them goes. $y is the text's baseline.
function Add-Choice($name, $tip, $y, $choices, $xs) {
  $parent = Add-Object ''
  $kids = @()
  for ($i = 0; $i -lt $choices.Count; $i++) {
    $value = Format-Name $choices[$i]
    $n = Add-Object ("<< /Type /Annot /Subtype /Widget /F 4 /P $pageObject 0 R /Parent $parent 0 R /AS /Off /TU $(Format-Text "$tip $($choices[$i])") " +
      "/Rect $(Get-Rect $xs[$i] ($y - 8.8) 11 11) /DA (/ZaDb 0 Tf 0 0 0 rg) /MK << /CA (l) >> /AP << /N << $value $dotOn 0 R /Off $dotOff 0 R >> >> >>")
    $kids += "$n 0 R"
    [void]$annots.Add($n)
    Write-Label ($xs[$i] + 15) $y $choices[$i]
  }
  $objects[$parent - 1] = "<< /FT /Btn /Ff 32768 /T $(Format-Text $name) /TU $(Format-Text $tip) /V /Off /Kids [$($kids -join ' ')] >>"
  [void]$fields.Add($parent)
}

# --- The page ----------------------------------------------------------------------------

Use-Page 1

Write-Box 0 0 $pageWidth 58 'dark'
Write-Box 0 58 306 4 'red'
Write-Box 306 58 306 4 'blue'
Write-Label 36 29 'Flip Rings: play test feedback' 20 'F2' 'white'
Write-Label 36 46 'Turn, flip, and sort every marble. Type your answers here, then save and send it back.' 9 'F1' 'white'

Write-Label 36 84 'Name' 9.5 'F2'
Add-TextField 'Name' 'Your name' 68 72 170 17
Write-Label 250 84 'Date' 9.5 'F2'
Add-TextField 'Date' 'Date' 276 72 76 17
Write-Label 364 84 'Device, browser' 9.5 'F2'
Add-TextField 'Device and browser' 'What you played on, and in which browser' 442 72 134 17

Write-Heading 110 'How to play' 'red'
foreach ($step in @(
    @(36, 129, '1', 'Start with How to play.', 'A quick practice puzzle.'),
    @(36, 156, '2', 'Play the original puzzles.', '1 to 12, from Easy to Hard.'),
    @(318, 129, '3', 'Then try the test feature.', 'Turn on Shared underside in Settings.'),
    @(318, 156, '4', 'Play those puzzles and compare.', 'You don''t have to finish. Play as much as you like.'))) {
  $x, $y, $number, $title, $text = $step
  Write-Label $x $y $number 12 'F2' 'blue'
  Write-Label ($x + 14) $y $title 9.5 'F2'
  Write-Label ($x + 14) ($y + 12) $text
}
Write-Label 36 183 'Shared underside: the two small tracks are halves of one ring. Drag either to pass marbles from side to side, then flip.' 9 'F1' 'soft'

# One column for each puzzle, and two rows for each way to play
Write-Heading 203 'What you played' 'red'
Write-Label 36 220 'Your best moves are on the Puzzles screen. Or press Copy my results there, and paste them under Comments.' 9 'F1' 'soft'
Write-Label 36 238 'Marbles' 9.5 'F2'
Add-Choice 'Marbles' 'How many marbles you mostly played with' 238 @('26', '34', '38') @(162, 231, 300)
Write-Label 36 257 'Puzzle' 9.5 'F2'
for ($i = 0; $i -lt 12; $i++) { Write-Label ($(if ($i -lt 9) { 173 } else { 170 }) + 34.5 * $i) 257 "$($i + 1)" 9.5 'F2' }
foreach ($set in @(@('Original', 262), @('Shared underside', 301))) {
  $name, $top = $set
  Write-Label 36 ($top + 12) "${name}: best" 9.5 'F2' 'blue'
  Write-Label 36 ($top + 30) 'Gave up'
  for ($i = 0; $i -lt 12; $i++) {
    $x = 162 + 34.5 * $i; $p = $i + 1
    Add-TextField "$name best puzzle $p" "$name, puzzle ${p}: your best result in moves" $x $top 29 16 -Centered -Max 3
    Add-Checkbox "$name gave up puzzle $p" "$name, puzzle ${p}: gave up" ($x + 9) ($top + 21)
  }
}

# Questions with three answers to pick from, one under the other. $y is where the first one goes.
function Add-Questions($y, $questions) {
  foreach ($q in $questions) {
    Write-Label 36 $y $q[1]
    Add-Choice $q[0] ($q[1] -replace '^\d+\.\s+', '') $y $q[2..4] @(318, 404, 490)
    $y += 16
  }
}

Write-Heading 354 'The game' 'red'
Write-Label 36 374 '1.  How much fun was it? (5 = a lot)'
Add-Choice '1 Fun' 'How much fun was it, from 1 to 5?' 374 @('1', '2', '3', '4', '5') @(318, 361, 404, 447, 490)
Add-Questions 390 @(
  @('2 How to play', '2.  Did How to play tell you enough to get going?', 'Yes', 'Mostly', 'No'),
  @('3 Difficulty', '3.  How hard were the original puzzles?', 'Too easy', 'About right', 'Too hard'),
  @('4 Order', '4.  Did each puzzle feel harder than the one before?', 'Yes', 'Mostly', 'No'),
  @('5 Turning', '5.  Did turning the rings work the way you wanted?', 'Yes', 'Mostly', 'No'),
  @('6 Flipping', '6.  Did flipping the sides feel good?', 'Yes', 'Mostly', 'No'),
  @('7 Preview', '7.  Was the preview of the backs easy to follow?', 'Yes', 'Mostly', 'No'))

Write-Heading 496 'Test feature: Shared underside' 'red'
Add-Questions 516 @(
  @('8 Shared clear', '8.  Did you understand how the shared track works?', 'Yes', 'Mostly', 'No'),
  @('9 Sliding', '9.  Did dragging the small tracks work well?', 'Yes', 'Mostly', 'No'),
  @('10 Shared difficulty', '10. Compared with the original, it was', 'Easier', 'The same', 'Harder'),
  @('11 Preferred', '11. Which way to play did you like more?', 'Original', 'Shared', 'Both the same'))

Write-Label 36 586 '12. Should Shared underside stay in the game? Why or why not?'
Add-TextField '12 Keep it' 'Should Shared underside stay in the game? Why or why not?' 36 592 540 38 -Multiline

Write-Heading 651 'Comments, suggestions and bug reports' 'red'
Write-Label 36 668 'For a bug, say what happened, in which puzzle (such as "38 marbles, shared, puzzle 3"), and what you were doing.' 9 'F1' 'soft'
Add-TextField 'Comments' 'Comments, suggestions and bug reports' 36 675 540 93 -Multiline

# --- Putting the file together -----------------------------------------------------------

$zapf = Add-Object '<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>'
$objects[0] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
$objects[1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
$objects[2] = "<< /Type /Pages /Kids [$((1..$pageCount | ForEach-Object { "$(3 + $_) 0 R" }) -join ' ')] /Count $pageCount >>"
for ($p = 1; $p -le $pageCount; $p++) {
  $content = Add-Stream '' $pageTexts[$p - 1].ToString()
  $objects[2 + $p] = "<< /Type /Page /Parent 3 0 R /MediaBox [0 0 $pageWidth $pageHeight] /Contents $content 0 R /Resources << /Font << /F1 1 0 R /F2 2 0 R >> >> " +
    "/Annots [$(($pageAnnots[$p - 1] | ForEach-Object { "$_ 0 R" }) -join ' ')] >>"
}
$form = Add-Object "<< /Fields [$(($fields | ForEach-Object { "$_ 0 R" }) -join ' ')] /DR << /Font << /Helv 1 0 R /ZaDb $zapf 0 R >> >> /DA (/Helv 9.5 Tf 0 0 0 rg) >>"
$catalog = Add-Object "<< /Type /Catalog /Pages 3 0 R /AcroForm $form 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>"
$info = Add-Object '<< /Title (Flip Rings: play test feedback) >>'

$pdf = New-Object Text.StringBuilder
[void]$pdf.Append("%PDF-1.6`n")
$offsets = @()
for ($i = 0; $i -lt $objects.Count; $i++) {
  $offsets += $pdf.Length
  [void]$pdf.Append("$($i + 1) 0 obj`n$($objects[$i])`nendobj`n")
}
$xref = $pdf.Length
[void]$pdf.Append("xref`n0 $($objects.Count + 1)`n0000000000 65535 f `n")
foreach ($o in $offsets) { [void]$pdf.Append($o.ToString('0000000000') + " 00000 n `n") }
[void]$pdf.Append("trailer`n<< /Size $($objects.Count + 1) /Root $catalog 0 R /Info $info 0 R >>`nstartxref`n$xref`n%%EOF`n")
$path = [IO.Path]::GetFullPath($Out)
[IO.File]::WriteAllBytes($path, [Text.Encoding]::GetEncoding(28591).GetBytes($pdf.ToString()))
"Saved $path ($($fields.Count) fields)"
