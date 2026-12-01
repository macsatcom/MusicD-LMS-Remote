package Plugins::MallardHelper::ApiLabels;

# RECORD LABELS, SERVED BY LYRION (bug-list item 70, Step 5) — the server's label routes over Labels.pm:
#   GET /mallard/api/home/label-of-the-week   { label, albums } — the week's label (6+ albums), kept for the week
#   GET /mallard/api/filters/labels           { labels, scanning, progress, count } — the Labels screen
#   GET /mallard/api/label-albums?label=&order=alpha|random
#   GET /mallard/api/settings/labels          { enabled, count, scanning }
# and the label each album is for the search, the album page's About, the Shelf and the Library's label facet. The labels
# come from the store's labels-cache (the labels found; a server mirrors its own), labels-override and labels-merges. As
# on the server, the label LISTS exist only while Labels is on in Settings; an album's own label is read either way.
# Finding labels (Lyrion's Qobuz label, MusicBrainz, iTunes) is the next step: until then scanning is false here.

use strict;
use Scalar::Util ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Labels;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;

my ($src, $srcKey, $built, $builtKey);

sub routes { ('home/label-of-the-week' => \&_week, 'filters/labels' => \&_list, 'label-albums' => \&_albums, 'settings/labels' => \&_settings) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

# The three documents read once per revision.
sub sources {
	my ($names, $nr) = Plugins::MallardHelper::Store::doc('labels-cache');
	my ($over, $or) = Plugins::MallardHelper::Store::doc('labels-override');
	my ($merges, $mr) = Plugins::MallardHelper::Store::doc('labels-merges');
	my $key = join '|', map { $_ // 0 } $nr, $or, $mr;
	($src, $srcKey) = (Plugins::MallardHelper::Labels::sources($names, $over, $merges), $key) unless $src && $srcKey eq $key;
	return $src;
}

sub enabled { my ($settings) = Plugins::MallardHelper::Store::doc('settings'); Plugins::MallardHelper::Settings::enabled($settings, 'labels') }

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
sub labelName { my $r = shift; my $n = labelFor($r->{title}, $r->{subtitle}); defined $n && length $n ? Plugins::MallardHelper::JS::str($n) : undef }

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
		my $noDataYet = !@$list && !($ix && @{ $ix->{records} });   # nothing yet: still reading
		$done->(200, { labels => $list, scanning => ($noDataYet ? \1 : \0), progress => 0, count => 0 + @{ $lx->{order} } });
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
	Plugins::MallardHelper::Index::ready(sub { $done->(200, { enabled => (enabled() ? \1 : \0), count => 0 + @{ labelIndex(shift)->{order} }, scanning => \0 }) });
}

1;
