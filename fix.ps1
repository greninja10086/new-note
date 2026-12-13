$path = 'd:\Projects\new-note\public\index.html'
$lines = Get-Content -Path $path
$out = @()
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -like '*share-btn*' -and $lines[$i] -like '*shareNote*' -and 
        ($i+1 -lt $lines.Count) -and ($lines[$i+1].Trim() -eq '')) {
        $out += $lines[$i]
        $i++ # skip the empty line
    } else {
        $out += $lines[$i]
    }
}
Set-Content -Path $path -Value $out -Encoding UTF8