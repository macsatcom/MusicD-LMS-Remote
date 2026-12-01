package Plugins::MallardHelper::ApiShelf;

# THE SHELF'S LIBRARY, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shape (lib/shelf-routes.js):
#   GET /mallard/api/shelf/albums[?sig=]   the whole library in the artist order a shop files by, sent once
# OFF BY DEFAULT: off, it answers 403 without building anything. Built once per index and favourites and kept; a page
# that sends back the signature it has is told `same` in a few bytes. The signature is this plugin's own (a fingerprint
# of what it sends), so a page asks the one it was given by; labels come with the Labels work (none until then).

use strict;
use Digest::SHA1 ();   # Lyrion's own (bootstrap), on every platform
use JSON::XS ();
use Scalar::Util ();
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Shelf;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Views;

my $SIG = JSON::XS->new->utf8->canonical;
my $answer;   # { key, sig, shelf }

sub routes { ('shelf/albums' => \&_albums) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

sub _albums {
	my ($q, $done) = @_;
	my ($settings) = Plugins::MallardHelper::Store::view('settings');
	return $done->(403, { error => 'Shelf is off in Settings', off => \1 }) unless Plugins::MallardHelper::Settings::enabled($settings, 'shelf');
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift or return $done->(503, { error => 'The library is not read yet' });
		my ($favs, $frev) = Plugins::MallardHelper::Store::view('favourites');
		my $key = Scalar::Util::refaddr($ix) . '|' . ($frev // 0) . '|' . Plugins::MallardHelper::ApiLabels::signature($ix);
		if (!$answer || $answer->{key} ne $key) {
			my %keys = map { ($_->{key} => 1) } @{ Plugins::MallardHelper::Favourites::rowsOf($favs) };
			my $albums = Plugins::MallardHelper::Views::libraryView($ix, { sort => 'artist' }, [], time() * 1000, \&Plugins::MallardHelper::ApiLabels::labelName);
			my $labelOf = Plugins::MallardHelper::ApiLabels::enabled() ? sub { Plugins::MallardHelper::ApiLabels::shownLabel($_[0]{title}, $_[0]{subtitle}) } : undef;
			my $shelf = Plugins::MallardHelper::Shelf::answer($albums, \%keys, $labelOf);
			$answer = { key => $key, sig => substr(Digest::SHA1::sha1_hex($SIG->encode($shelf)), 0, 16), shelf => $shelf };
		}
		my $sig = _q($q->{sig});
		return $done->(200, { same => \1, sig => $answer->{sig} }) if defined $sig && length $sig && "$sig" eq $answer->{sig};
		# the kinds of release, Rouen's vocabulary (lib/albumkinds.js KINDS). The whole library's answer is encoded ONCE per
		# change and its bytes kept (encoding it is the slow half, on Lyrion's one thread): Api.pm's own encoder, as before.
		$answer->{body} //= Plugins::MallardHelper::Api::encode_json({ total => 0 + @{ $answer->{shelf}{albums} }, sig => $answer->{sig}, kinds => \@Plugins::MallardHelper::Shelf::KINDS, %{ $answer->{shelf} } });
		$done->(200, \$answer->{body}, { 'Content-Type' => 'application/json; charset=utf-8' });
	});
}

1;
