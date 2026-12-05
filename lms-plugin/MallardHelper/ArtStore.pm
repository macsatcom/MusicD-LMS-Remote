package Plugins::MallardHelper::ArtStore;

# AN ALBUM'S COVER, KEPT BY THE PLUGIN (bug-list item 70, Step 5; lib/albumart.js's store): a cover chosen by hand or
# found for an album with none is downloaded ONCE and kept in <prefs>/plugin/mallard-artwork/ (prefs, as the store: the
# owner's covers must survive a cache clear), never written next to the music. Its key is content-addressed —
# "art-" + sha1(album|address) — so a new cover mints a new key and caching it forever stays safe. index.json says
# which file each key is (entries), each album's cover (byAlbum, by the album's ORIGINAL title and artist, so a rescan
# keeps it) and when a full lookup last failed (misses: retried after a week). The background sweep fills in covers for
# the library's albums with none, one album at a time, the sources in the server's order, stopping at the first that
# downloads. COVERS THE SERVER SAVED live in its data folder: they move into Lyrion with the step that retires it.

use strict;
use File::Spec::Functions qw(catdir catfile);
use JSON::XS ();
use Time::HiRes ();
use Plugins::MallardHelper::Covers;
use Plugins::MallardHelper::MusicBrainz;
use Plugins::MallardHelper::Web;

use constant MISS => 7 * 24 * 60 * 60;
use constant MAX_IMAGE => 15 * 1024 * 1024;
my %EXT = ('image/jpeg' => '.jpg', 'image/png' => '.png', 'image/webp' => '.webp', 'image/gif' => '.gif');
my $json = JSON::XS->new->utf8->canonical;
my ($idx, $log, $sweeping, $pending);   # $pending: the newest index's records, asked for while a sweep ran (item 231)

sub init { $log = shift }

# The index read again at the next use (a restore wrote it).
sub forget { $idx = undef }

sub dir { catdir(Slim::Utils::Prefs::dir(), 'plugin', 'mallard-artwork') }
sub _mkdir { my $d = dir(); mkdir catdir(Slim::Utils::Prefs::dir(), 'plugin'); mkdir $d; $d }

sub _load {
	return $idx if $idx;
	my $raw;
	if (open(my $fh, '<:raw', catfile(dir(), 'index.json'))) { local $/; $raw = <$fh> }
	my $j = defined $raw ? eval { $json->decode($raw) } : undef;
	$idx = { entries => {}, byAlbum => {}, misses => {} };
	$idx->{$_} = $j->{$_} for grep { ref $j eq 'HASH' && ref $j->{$_} eq 'HASH' } qw(entries byAlbum misses);
	return $idx;
}
sub _save {
	my $d = _mkdir();
	my $tmp = catfile($d, "index.json.$$");
	open(my $fh, '>:raw', $tmp) or return $log && $log->warn("mallard artwork: can't write its index: $!");
	print $fh $json->encode(_load());
	close $fh;
	rename $tmp, catfile($d, 'index.json');
}

# The album's stored cover key, or undef.
sub storedFor { my ($title, $artist) = @_; _load()->{byAlbum}{ Plugins::MallardHelper::Covers::albumKeyOf($title, $artist) } }

# A stored cover's bytes and type, or ().
sub read {
	my $key = shift;
	my $e = _load()->{entries}{$key} or return ();
	open(my $fh, '<:raw', catfile(dir(), $e->{file})) or return ();
	my $body = do { local $/; <$fh> };
	return ($body, $e->{type} || 'image/jpeg');
}

# Download [url] and keep it as the album's cover, to [cb]: ($key) or (undef, $error). The caller guards a caller-chosen
# address (UrlGuard.pm); the sweep's come from the sources themselves.
sub save {
	my ($title, $artist, $url, $source, $cb) = @_;
	Plugins::MallardHelper::Web::getImage($url, { 'User-Agent' => $Plugins::MallardHelper::MusicBrainz::UA }, 20, MAX_IMAGE, sub {
		my ($body, $type) = @_;
		return $cb->(undef, $type) unless defined $body;
		my $aKey = Plugins::MallardHelper::Covers::albumKeyOf($title, $artist);
		my $key = Plugins::MallardHelper::Covers::artKeyFor($aKey, $url);
		my $file = $key . ($EXT{$type} || '.img');
		my $d = _mkdir();
		open(my $fh, '>:raw', catfile($d, $file)) or return $cb->(undef, "can't keep the cover: $!");
		print $fh $body;
		close $fh;
		my $s = _load();
		my $prev = $s->{byAlbum}{$aKey};   # a cover it replaces goes
		if ($prev && $prev ne $key && $s->{entries}{$prev}) { unlink catfile($d, $s->{entries}{$prev}{file}); delete $s->{entries}{$prev} }
		$s->{entries}{$key} = { file => $file, type => $type, source => $source, at => int(Time::HiRes::time() * 1000) };
		$s->{byAlbum}{$aKey} = $key;
		delete $s->{misses}{$aKey};
		_save();
		$cb->($key);
	});
}

# A cover for an album with none, from the sources in order, the first that downloads; to [cb]: ($key) or ().
sub resolve {
	my ($title, $artist, $mbid, $cb) = @_;
	my $aKey = Plugins::MallardHelper::Covers::albumKeyOf($title, $artist);
	my $s = _load();
	return $cb->($s->{byAlbum}{$aKey}) if $s->{byAlbum}{$aKey};
	my $miss = $s->{misses}{$aKey};
	return $cb->() if $miss && Time::HiRes::time() * 1000 - $miss < MISS * 1000;
	my @steps = Plugins::MallardHelper::ApiCovers::producers($title, $artist, $mbid);
	my $next; $next = sub {
		my $step = shift @steps or do { undef $next; $s->{misses}{$aKey} = int(Time::HiRes::time() * 1000); _save(); return $cb->() };
		$step->(sub {
			my @cands = @{ shift() || [] };
			my $try; $try = sub {
				my $c = shift @cands or do { undef $try; return $next->() };
				save($title, $artist, $c->{url}, $c->{source}, sub { my $key = shift; return $try->() unless $key; undef $try; undef $next; $cb->($key) });
			};
			$try->();
		});
	};
	$next->();
}

# Covers for every album in [records] with none (one sweep at a time), each found one set on its record at once.
sub sweep {
	my $records = shift;
	# a sweep asked for while one runs (a build ended): that one is over the old index's records — it stops at its next
	# album and this one follows, never dropped (the new index's albums with no cover waited for the next build)
	if ($sweeping) { $pending = $records; return }
	my @todo = grep { !$_->{image_key} } @$records;
	return unless @todo;
	$sweeping = 1;
	my ($found, $n) = (0, 0 + @todo);
	$log->info("mallard artwork: $n album(s) without a cover") if $log;
	my $next; $next = sub {
		if (my $newer = $pending) { undef $pending; undef $next; $sweeping = 0; return sweep($newer) }
		my $rec = shift @todo or do { undef $next; $sweeping = 0; $log->info("mallard artwork: $found of $n covers found") if $log; return };
		resolve($rec->{origTitle} || $rec->{title}, $rec->{origArtist} || $rec->{subtitle}, $rec->{mbid}, sub {
			my $key = shift;
			if ($key) { $rec->{image_key} = $key; $found++ }
			$next->();
		});
	};
	$next->();
}

1;
