package Plugins::MallardHelper::ApiLabels;

# RECORD LABELS, SERVED BY LYRION (bug-list item 70, Step 5) — the server's label routes over Labels.pm:
#   GET /mallard/api/home/label-of-the-week   { label, albums } — the week's label (6+ albums), kept for the week
#   GET /mallard/api/filters/labels           { labels, scanning, progress, count } — the Labels screen
#   GET /mallard/api/label-albums?label=&order=alpha|random
#   GET /mallard/api/settings/labels          { enabled, count, scanning }
# and the label each album is for the search, the album page's About, the Shelf and the Library's label facet. The labels
# come from the store's labels-cache (the labels found; a server mirrors its own), labels-override and labels-merges. As
# on the server, the label LISTS exist only while Labels is on in Settings; an album's own label is read either way.
# Finding them is LabelScan.pm's: GET labels-scan-status, labels-scan-log; POST labels/rescan, labels/rescan-force and
# settings/labels { enabled } — refused while a server mirrors the store (it finds them then). Merging label tiles:
# POST labels/merge { items: [target, ...sources] }, DELETE labels/merge/<sourceKey> (labels-merges; refused the same way).
# Label logos are not ported (owner, 1 Dec: they came from Discogs, with a key).

use strict;
use Scalar::Util ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Labels;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;

my ($src, $srcKey, $built, $builtKey);

sub routes { ('home/label-of-the-week' => \&_week, 'filters/labels' => \&_list, 'label-albums' => \&_albums, 'settings/labels' => \&_settings,
	'labels-scan-status' => \&_status, 'labels-scan-log' => \&_log) }
sub posts { ('labels/rescan' => sub { _rescan(0, @_) }, 'labels/rescan-force' => sub { _rescan(1, @_) }, 'settings/labels' => \&_setEnabled, 'labels/merge' => \&_merge) }
sub patterns { (['DELETE', qr{^labels/merge/([^/]+)$}, \&_unmerge]) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

# The three documents read once per revision.
sub sources {
	my ($names, $nr) = Plugins::MallardHelper::Store::view('labels-cache');
	my ($over, $or) = Plugins::MallardHelper::Store::view('labels-override');
	my ($merges, $mr) = Plugins::MallardHelper::Store::view('labels-merges');
	my $key = join '|', map { $_ // 0 } $nr, $or, $mr;
	($src, $srcKey) = (Plugins::MallardHelper::Labels::sources($names, $over, $merges), $key) unless $src && $srcKey eq $key;
	return $src;
}

sub enabled { my ($settings) = Plugins::MallardHelper::Store::view('settings'); Plugins::MallardHelper::Settings::enabled($settings, 'labels') }

# What the label answers are built from, for a cache key.
sub signature { my $ix = shift; sources(); join '|', $srcKey, enabled(), ($ix ? Scalar::Util::refaddr($ix) : 0) }

# The label index over the library's shown albums (empty while Labels is off).
sub labelIndex {
	my $ix = shift;
	my $key = signature($ix);
	return $built if $built && $builtKey eq $key;
	$built = enabled() && $ix ? Plugins::MallardHelper::Labels::build(sources(), $ix->{shown} || $ix->{records}) : { order => [], map => {} };
	$builtKey = $key;
	return $built;
}

# An album's label as Lyrion's caches hold it (the Library's facet), and as shown (canonical: About, the Shelf).
sub labelFor { my ($title, $subtitle) = @_; Plugins::MallardHelper::Labels::forAlbum(sources(), $title, $subtitle) }
sub shownLabel { my $l = labelFor(@_); defined $l && length $l ? Plugins::MallardHelper::Labels::canonicalName($l) : undef }
# The Library's facet reads an album's label by its record.
# (Called once per album on every Library page and facet count: the album's key is the index's own normalised title and
# artist — Labels::albumKey's very form — rather than normalising both again for every album on every request.)
sub labelName {
	my $r = shift;
	my $src = sources();
	my $k = defined $r->{nTitle} && defined $r->{nArtist} ? "$r->{nTitle}||$r->{nArtist}" : Plugins::MallardHelper::Labels::albumKey($r->{title}, $r->{subtitle});
	my $n = $src->{overrides}{$k} // $src->{names}{$k};
	defined $n && length $n ? Plugins::MallardHelper::JS::str($n) : undef;
}

sub _week {
	my ($q, $done) = @_;
	return $done->(200, { label => undef, albums => [] }) unless enabled();
	Plugins::MallardHelper::Index::ready(sub {
		my $lx = labelIndex(shift);
		my $wk = Plugins::MallardHelper::Labels::isoWeekKey();
		my $keys = Plugins::MallardHelper::Labels::weekCandidates($lx, 6);
		return $done->(200, { label => undef, albums => [] }) unless @$keys;
		my %has = map { ($_ => 1) } @$keys;
		my $picked = Plugins::MallardHelper::ApiBrowse::stable('lotw', $wk, sub { $has{ $_[0] } }, sub { $keys->[ Plugins::MallardHelper::Browse::fnv1aHash($wk) % @$keys ] });
		my $e = defined $picked ? $lx->{map}{$picked} : undef;
		return $done->(200, { label => undef, albums => [] }) unless $e;
		my @a = @{ $e->{albums} }; splice @a, 24 if @a > 24;
		$done->(200, { label => $e->{display}, albums => [ map { +{ offset => 0 + $_->{offset}, title => $_->{title} || '', subtitle => $_->{subtitle} || '', image_key => $_->{image_key} || undef, source => $_->{source} || undef } } @a ] });
	});
}

sub _list {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $lx = labelIndex($ix);
		my $list = Plugins::MallardHelper::Labels::list($lx, sources());
		Plugins::MallardHelper::LabelScan::maybe() if enabled();   # a scan when none has run, or the last is stale
		my $st = Plugins::MallardHelper::LabelScan::status();
		my $noDataYet = !@$list && (${ $st->{scanning} } || !($ix && @{ $ix->{records} }));   # nothing yet: still finding
		$done->(200, { labels => $list, scanning => (${ $st->{scanning} } || $noDataYet ? \1 : \0), progress => $st->{progress}, count => 0 + @{ $lx->{order} } });
	});
}

sub _albums {
	my ($q, $done) = @_;
	my $name = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy(_q($q->{label})) ? Plugins::MallardHelper::JS::str(_q($q->{label})) : '');
	return $done->(400, { error => 'label query parameter required' }) unless length $name;
	Plugins::MallardHelper::Index::ready(sub { $done->(200, Plugins::MallardHelper::Labels::albums(labelIndex(shift), $name, _q($q->{order}), sources())) });
}

sub _settings {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub { $done->(200, { enabled => (enabled() ? \1 : \0), count => 0 + @{ labelIndex(shift)->{order} }, scanning => Plugins::MallardHelper::LabelScan::status()->{scanning} }) });
}

sub _status {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub { $done->(200, { %{ Plugins::MallardHelper::LabelScan::status() }, count => 0 + @{ labelIndex(shift)->{order} } }) });
}

# Off, or a server finds the labels while it runs: refused, as the server refuses a scan while Labels is off.
sub _refused {
	my ($done, $why) = @_;
	return $done->(409, { error => 'Labels is off in Settings' }), 1 unless enabled();
	return $done->(409, { error => $why || 'The Mallard server finds the labels while it runs', server => \1 }), 1 if Plugins::MallardHelper::Store::mirrored();
	return 0;
}

sub _rescan {
	my ($force, $q, $done) = @_;
	return if _refused($done);
	my $why = Plugins::MallardHelper::LabelScan::rescan($force);
	$done->(200, length $why ? { ok => \0, reason => $why } : { ok => \1 });
}

sub _setEnabled {
	my ($q, $done) = @_;
	return $done->(400, { error => 'enabled required' }) unless exists $q->{enabled} && defined $q->{enabled};
	my $was = enabled();
	return unless Plugins::MallardHelper::ApiSettings::_save({ labels => (Plugins::MallardHelper::JS::truthy($q->{enabled}) ? \1 : \0) }, $done);
	Plugins::MallardHelper::LabelScan::start() if enabled() && !$was;   # switched on: find them now, not at the next hourly check
	$done->(200, { ok => \1, enabled => (enabled() ? \1 : \0) });
}

# Merging tiles, as the server's mergeLabels / unmerge: the store's labels-merges, then the scan log says so.
sub _merges {
	my ($done, $change, $say) = @_;
	return if _refused($done, 'The Mallard server keeps your label merges while it runs: make this one there');
	my ($doc, $rev) = Plugins::MallardHelper::Store::doc('labels-merges');
	my ($new, $error) = $change->($doc);
	return $done->(400, { ok => \0, error => $error }) unless $new;
	return $done->(409, { error => 'Changed elsewhere: try again' }) unless defined Plugins::MallardHelper::Store::put('labels-merges', $new, $rev);
	Plugins::MallardHelper::LabelScan::note($say);
	$done->(200, { ok => \1 });
}
sub _merge {
	my ($q, $done) = @_;
	my $items = $q->{items};
	my $n = ref $items eq 'ARRAY' ? @$items - 1 : 0;
	my $to = ref $items eq 'ARRAY' && ref $items->[0] eq 'HASH' ? Plugins::MallardHelper::JS::str($items->[0]{display}) : '';
	_merges($done, sub { Plugins::MallardHelper::Labels::mergeDoc(shift, $items) }, "[labels] merged $n label(s) into '$to'");
}
sub _unmerge { my ($q, $done, $key) = @_; _merges($done, sub { (Plugins::MallardHelper::Labels::unmergeDoc(shift, $key)) }, "[labels] unmerged key '$key'") }

# The scan log, as text (an attachment when there is one).
sub _log {
	my ($q, $done) = @_;
	my $f = Plugins::MallardHelper::LabelScan::logFile();
	my $text;
	if (-s $f && open(my $fh, '<:raw', $f)) { local $/; $text = <$fh>; close $fh }
	return $done->(200, \"No scan log yet \xe2\x80\x94 run a scan first.\n", { 'Content-Type' => 'text/plain; charset=utf-8' }) unless defined $text;
	$done->(200, \$text, { 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Disposition' => 'attachment; filename="labels-scan.log"' });
}

1;
